'use strict';
/* NETGAME — the night watch on several devices: two to four players, each on their own phone or tablet, guard the
   same storehouse together (net.js between them). Each has a nisse, the two powers and porridge of their own; the
   cookies, the night and every defender are shared (a defender can be upgraded by anyone, sold only by whoever built it).
   The room: one device makes it and shows a four-digit code, up to three others type it in. The host picks the night,
   how hard it is and whether it is the long night.
   The night: every device plays the same night from the same settings (sim.js is exact: fixed steps, a seeded
   generator). The host's night is the real one. Everything a player does is a command ({ k: 'build' | 'up' | 'sell' |
   'aim' | 'go' | 'bell' | 'sun' | 'call' }); a guest sends its commands to the host, the host carries out each one at its
   next step and tells everyone which player's command came at which step, how far it has come, how fast it goes and
   whether it has paused. The guests play their night up to there, a little behind (a tenth of a second), with the
   commands at exactly the same steps.
   Checks: every two seconds the host sends a fingerprint of its night; a guest whose night differs (or that has
   fallen far behind) gets an exact copy of the host's night and plays on from there.
   Away: a player whose link goes down keeps the seat; a helper (the bot) plays for that nisse meanwhile, and when the
   player is back, the host sends the night as it is now. A player who leaves is replaced by the helper. */
(function () {
  const G = window.G, DT = G.DT, say = G.say;
  const APP = 'luke8-vakt';
  const NETV = 1;                 // the game's own version for the room (all must play the same night)
  const BUF = 6;                  // steps (of 1/60 s) a guest stays behind the host, at 1×
  const CHUNK = 30000;            // characters per piece of a copy
  const HASH_EVERY = 120;         // steps between fingerprints

  G.NET_WHY = KAL.en ? {
    notfound: (c) => 'Room ' + c + ' not found. Check the code, and that the host has it open.',
    full: () => 'The room is full.',
    busy: () => 'They are in the middle of a night. Try again when it is over.',
    old: () => 'The host has another version of the game. Reload the page on both.',
    noconnect: () => 'Found the room but could not connect. Try on the same wifi.',
    lost: () => 'Lost contact with the host.',
    bye: () => 'The host closed the room.',
  } : {
    notfound: (c) => 'Fant ikke rom ' + c + '. Sjekk koden, og at verten har rommet åpent.',
    full: () => 'Rommet er fullt.',
    busy: () => 'De er midt i en natt. Prøv igjen når den er over.',
    old: () => 'Verten har en annen utgave av spillet. Last siden på nytt på begge.',
    noconnect: () => 'Fant rommet, men fikk ikke kontakt. Prøv på samme wifi.',
    lost: () => 'Mistet kontakten med verten.',
    bye: () => 'Verten stengte rommet.',
  };
  const playerName = (q, i) => (q && q.name) || say('SPILLER ', 'PLAYER ') + (i + 1);
  G.netPlayerName = playerName;
  const randSeed = () => (Math.random() * 1e9) >>> 0;

  // ================= THE ROOM =================
  // seats: [{ kind: 'host' | 'guest' | 'off', name, peer, away }]
  class Session {
    constructor(host) { this.host = host; this.seats = null; this.me = host ? 0 : -1; this.status = host ? 'open' : 'connecting'; this.err = null; this.code = ''; this.setup = null; this.night = null; }
    static host() {
      const N = new Session(true), st = G.store.get('netsetup', {}) || {};
      N.setup = { mi: G.clamp(st.mi | 0, 0, G.MAPS.length - 1), level: st.level == null ? 1 : G.clamp(st.level | 0, 0, 2), endless: !!st.endless };
      N.seats = [{ kind: 'host', name: KAL.NAME || '' }, { kind: 'off' }, { kind: 'off' }, { kind: 'off' }];
      N.room = G.Net.host(APP, { max: 3, onPeer: (id) => N.peerIn(id), onMsg: (id, m) => N.msg(id, m), onLeave: (id) => N.peerOut(id), onAway: (id) => N.peerAway(id), onBack: (id) => N.peerBack(id) });
      N.code = N.room.code;
      return N;
    }
    static join(code) {
      const N = new Session(false);
      N.code = code;
      N.room = G.Net.join(APP, code, {
        onOpen: () => { N.status = 'waiting'; N.room.toHost({ t: 'me', v: NETV, name: KAL.NAME || '' }); },
        onMsg: (id, m) => N.msg(id, m), onLost: (why) => N.lostHost(why), onFail: (why) => N.failed(why), onAway: () => N.hostAway(), onBack: () => N.hostBack(),
      });
      return N;
    }
    players() { return this.seats ? this.seats.filter((q) => q.kind !== 'off').length : 0; }
    seatOf(peer) { return this.seats ? this.seats.findIndex((q) => q.kind === 'guest' && q.peer === peer) : -1; }
    open() { return !!(this.room && this.room.mq && this.room.mq.some((m) => m.ok)); }
    save() { if (this.host) G.store.set('netsetup', this.setup); }
    scene(fn, ...a) { const S = G.scene; if (S && S[fn]) S[fn](...a); }

    // ---- the host ----
    peerIn(id) {
      const i = this.seats.findIndex((q, k) => k > 0 && q.kind === 'off');
      if (i < 0 || this.room.locked) { this.room.send(id, { t: i < 0 ? 'nofree' : 'busy' }); return; }
      this.seats[i] = { kind: 'guest', peer: id, name: '' };
      G.audio.sfx('select');
      this.changed();
    }
    peerOut(id) {
      const i = this.seatOf(id);
      if (i < 0) return;
      this.seats[i] = { kind: 'off' };
      this.changed();
      this.scene('onNetLeave', i);
    }
    peerAway(id) { const i = this.seatOf(id); if (i < 0) return; this.seats[i].away = true; this.changed(); this.scene('onNetAway', i); }
    peerBack(id) {
      const i = this.seatOf(id);
      if (i < 0) { this.peerIn(id); return; }
      this.seats[i].away = false;
      this.sendLobby();
      if (this.night && G.sceneName === 'play') this.scene('onNetBack', i, id);
      else this.room.send(id, { t: 'tolobby' });
    }
    lobbyFor(peer) {
      return { t: 'lobby', v: NETV, code: this.code, me: this.seatOf(peer), setup: this.setup, seats: this.seats.map((q) => ({ kind: q.kind, name: q.name || '', away: !!q.away })) };
    }
    sendLobby() { if (this.host) for (const id of this.room.peerIds()) this.room.send(id, this.lobbyFor(id)); }
    changed() { this.save(); this.sendLobby(); this.scene('onNetLobby'); }
    setOpt(k, v) { this.setup[k] = v; this.changed(); }
    // the night: the settings every device builds it from, and who plays which nisse
    start() {
      if (this.players() < 2) return false;
      const s = this.setup, who = [];
      this.seats.forEach((q, i) => { if (q.kind !== 'off') who.push({ seat: i, name: playerName(q, i).slice(0, 14) }); });
      const cfg = { map: G.MAPS[s.mi].id, level: s.level, seed: randSeed(), n: who.length, endless: !!s.endless };
      this.night = { t: 'start', v: NETV, id: randSeed(), cfg, who };
      this.room.locked = true;
      this.room.broadcast(this.night);
      this.save();
      G.setScene('play', { net: { cfg: JSON.parse(JSON.stringify(cfg)), me: 0, st: this.night } });
      return true;
    }
    toLobby() {
      this.night = null;
      this.room.locked = false;
      this.room.broadcast({ t: 'tolobby' });
      this.sendLobby();
      G.setScene('room', {});
    }

    // ---- both ----
    msg(id, m) {
      if (this.host) {
        if (m.t === 'me') {
          const i = this.seatOf(id);
          if (m.v !== NETV) { this.room.send(id, { t: 'old' }); return; }
          if (i >= 0) { this.seats[i].name = KAL.clean(String(m.name || '')).toLocaleUpperCase(KAL.en ? 'en' : 'nb'); this.changed(); }
          return;
        }
        this.scene('onNet', id, m);
        return;
      }
      switch (m.t) {
        case 'lobby':
          if (m.v !== NETV) { this.failed('old'); return; }
          this.seats = m.seats; this.me = m.me; this.setup = m.setup; this.code = m.code || this.code;
          if (this.status !== 'lobby') { this.status = 'lobby'; if (G.sceneName === 'net') G.setScene('room', {}); }
          this.scene('onNetLobby');
          break;
        case 'nofree': this.failed('full'); break;
        case 'busy': this.failed('busy'); break;
        case 'old': this.failed('old'); break;
        case 'start': {
          if (m.v !== NETV) { this.failed('old'); return; }
          // (sent again when we come back: the night we are in goes on, and a copy of it follows)
          const sc = G.scene;
          if (G.sceneName === 'play' && sc.net && sc.net.id === m.id) break;
          this.night = m;
          const me = m.who.findIndex((w) => w.seat === this.me);
          G.setScene('play', { net: { cfg: JSON.parse(JSON.stringify(m.cfg)), me: Math.max(0, me), st: m } });
          break;
        }
        case 'tolobby': this.night = null; if (this.status === 'lobby') G.setScene('room', {}); break;
        default: this.scene('onNet', id, m);
      }
    }
    hostAway() { this.awayNow = true; this.scene('onNetAway', -1); }
    hostBack() { this.awayNow = false; this.scene('onNetHostBack'); }
    lostHost(why) { this.status = 'lost'; this.err = why; this.awayNow = false; if (G.nattvakt === this) G.nattvakt = null; this.scene('onNetLost', why); }
    failed(why) { this.status = 'failed'; this.err = why; this.room.close(); if (G.nattvakt === this) G.nattvakt = null; this.scene('onNetFail', why); }
    close() { this.room.close(); if (G.nattvakt === this) G.nattvakt = null; }
  }
  G.VaktSession = Session;
  G.nattvakt = null;

  // ================= THE NIGHT ON SEVERAL DEVICES =================
  // S: the play scene (its sim, and drain() for what happens); net: { cfg, me, st }.
  class Coop {
    constructor(S, net) {
      const N = G.nattvakt;
      this.S = S; this.sim = S.sim; this.N = N; this.host = !!(N && N.host); this.id = net.st.id;
      this.who = net.st.who.map((w) => ({ seat: w.seat, name: w.name, away: false, left: false }));
      this.me = net.me;
      this.acc = 0; this.speed = 1; this.paused = false; this.notes = [];
      // host
      this.queue = []; this.out = []; this.hs = []; this.sentT = 0; this.snapT = new Map(); this.snapN = 0; this.bots = [];
      // guest
      this.pend = []; this.safe = 0; this.hostH = new Map(); this.lastK = performance.now(); this.parts = null; this.wantSnap = false; this.askT = -9;
      this.stats = { desync: 0, snaps: 0, late: 0 };
      G.lockStats = this.stats;
    }
    get room() { return this.N ? this.N.room : null; }
    name(p) { const w = this.who[p]; return w ? w.name || say('SPILLER ', 'PLAYER ') + (p + 1) : ''; }
    note(text, col) { this.notes.push({ text, col: col || '#ffd0a0', t: 0 }); if (this.notes.length > 3) this.notes.shift(); }
    detach() { this.S = { drain() {}, sim: this.sim }; this.bots.length = 0; }

    // ---- commands ----
    cmd(c) {
      if (this.host) { this.queue.push({ c, p: this.me }); return true; }
      if (this.room) this.room.toHost({ t: 'cmd', c });
      return true;
    }
    setSpeed(n) { this.speed = n; }
    setPause(on) { this.paused = on; this.sentT = 0; }

    // ---- per frame ----
    update(dt) {
      for (let i = this.notes.length - 1; i >= 0; i--) { this.notes[i].t += dt; if (this.notes[i].t > 4) this.notes.splice(i, 1); }
      if (this.host) this.hostStep(dt); else this.guestStep(dt);
    }
    hostStep(dt) {
      const sim = this.sim, s = sim.s;
      if (!this.paused) {
        this.acc += Math.min(dt, 0.1) * this.speed;
        let k = 0;
        const cap = 8 * this.speed;
        while (this.acc >= DT && k < cap) {
          this.acc -= DT; k++;
          for (const b of this.bots) b.tick(DT);
          if (this.queue.length) {
            const q = this.queue;
            this.queue = [];
            for (const it of q) if (sim.cmd(it.c, it.p)) this.out.push([s.n, it.p, it.c]);
          }
          sim.step();
          this.S.drain();
          if (s.n % HASH_EVERY === 0) this.hs.push([s.n, sim.hash()]);
          if (s.over) { this.acc = 0; break; }
        }
        if (k >= cap) this.acc = 0;
      }
      const t = performance.now();
      if (this.room && (this.out.length || this.hs.length || t - this.sentT > 50)) {
        this.sentT = t;
        this.room.broadcast({ t: 'k', n: s.n, c: this.out, h: this.hs, sp: this.speed, ps: this.paused ? 1 : 0 });
        this.out = []; this.hs = [];
      }
    }
    guestStep(dt) {
      const sim = this.sim, s = sim.s, B = BUF * this.speed, behind = this.safe - s.n;
      // a little behind the host: faster when further behind, a little slower when the margin is gone
      const rate = behind > B ? Math.min(4, 1 + (behind - B) / 24) : behind < B / 2 ? 0.85 : 1;
      this.acc += Math.min(dt, 0.1) * rate * this.speed;
      let want = Math.floor(this.acc / DT);
      if (behind > 360) want = Math.max(want, Math.min(behind - B, 90));
      if (behind > 3000 && !this.wantSnap) this.askSnap();     // far behind (the screen was off): a copy is quicker
      let k = 0;
      while (k < want && s.n < this.safe) {
        while (this.pend.length && this.pend[0][0] <= s.n) {
          const [n, p, c] = this.pend.shift();
          if (n < s.n) { this.stats.late++; this.askSnap(); continue; }
          sim.cmd(c, p);
        }
        sim.step(); k++;
        this.S.drain();
        const h = this.hostH.get(s.n);
        if (h != null) { this.hostH.delete(s.n); if (h !== sim.hash()) { this.stats.desync++; G.log('net: astray at step ' + s.n); this.askSnap(); } }
      }
      this.acc = G.clamp(this.acc - k * DT, 0, DT * 2 * this.speed);
      if (this.hostH.size > 64) for (const n of [...this.hostH.keys()]) if (n < s.n) this.hostH.delete(n);
    }
    askSnap() {
      const t = G.time;
      if (this.wantSnap && t - this.askT < 4) return;
      this.wantSnap = true; this.askT = t;
      if (this.room) this.room.toHost({ t: 'resync' });
    }
    // (guest) the host has stopped talking (its screen went off, or the network): shown after a moment
    stalled() { return !this.host && performance.now() - this.lastK > 2500; }

    // ---- messages ----
    playerOf(peer) { const seat = this.N ? this.N.seatOf(peer) : -1; return this.who.findIndex((w) => w.seat === seat); }
    msg(id, m) {
      if (this.host) {
        if (m.t === 'cmd' && m.c && typeof m.c === 'object') { const p = this.playerOf(id); if (p >= 0 && !this.who[p].left) this.queue.push({ c: m.c, p }); }
        else if (m.t === 'resync') { const t = performance.now(); if (t - (this.snapT.get(id) || -1e9) > 1000) { this.snapT.set(id, t); this.sendSnap(id); } }
        return;
      }
      switch (m.t) {
        case 'k':
          this.lastK = performance.now();
          for (const c of m.c) this.pend.push(c);
          for (const h of m.h) this.hostH.set(h[0], h[1]);
          if (m.n > this.safe) this.safe = m.n;
          this.speed = m.sp || 1;
          this.paused = !!m.ps;
          break;
        case 'sp': {
          if (!this.parts || this.parts.id !== m.id) this.parts = { id: m.id, n: m.n, got: 0, d: [] };
          const P = this.parts;
          if (P.d[m.i] == null) { P.d[m.i] = m.d; P.got++; }
          if (P.got === P.n) { this.parts = null; this.applySnap(JSON.parse(P.d.join(''))); }
          break;
        }
        case 'who': m.w.forEach((w, i) => { if (this.who[i]) { this.who[i].away = !!w.a; this.who[i].left = !!w.l; } }); break;
        default: break;
      }
    }
    sendSnap(id) {
      const s = JSON.stringify({ n: this.sim.s.n, st: this.sim.snap() }), n = Math.ceil(s.length / CHUNK), sid = ++this.snapN;
      for (let i = 0; i < n; i++) this.room.send(id, { t: 'sp', id: sid, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) });
      this.stats.snaps++;
      G.log('net: copy to ' + id + ' ' + (s.length / 1024).toFixed(0) + ' KB');
    }
    applySnap(o) {
      this.sim.load(o.st);
      this.pend = this.pend.filter((p) => p[0] >= o.n);
      if (o.n > this.safe) this.safe = o.n;
      for (const n of [...this.hostH.keys()]) if (n <= o.n) this.hostH.delete(n);
      this.acc = 0; this.wantSnap = false; this.stats.snaps++;
      this.lastK = performance.now();
      if (this.S.afterSnap) this.S.afterSnap();
    }

    // ---- (host) players away, back and gone: a helper plays their nisse meanwhile ----
    sendWho() { if (this.host && this.room) this.room.broadcast({ t: 'who', w: this.who.map((w) => ({ a: w.away ? 1 : 0, l: w.left ? 1 : 0 })) }); }
    helper(p, on) {
      const i = this.bots.findIndex((b) => b.p === p);
      if (on && i < 0) {
        const b = new G.Bot(this.sim, p, 0.8);
        b.noCall = true;
        b.send = (c) => this.queue.push({ c, p });
        this.bots.push(b);
      } else if (!on && i >= 0) this.bots.splice(i, 1);
    }
    seatAway(seat, on) {
      const p = this.who.findIndex((w) => w.seat === seat);
      if (p < 0) return -1;
      this.who[p].away = on;
      this.helper(p, on || this.who[p].left);
      this.sendWho();
      return p;
    }
    seatLeft(seat) {
      const p = this.who.findIndex((w) => w.seat === seat);
      if (p < 0) return -1;
      this.who[p].left = true; this.who[p].away = false;
      this.helper(p, true);
      this.sendWho();
      return p;
    }
    // (host) a guest is back: the night it is in, as it is now
    welcome(id) {
      if (!this.room) return;
      this.room.send(id, this.N.night);
      this.sendWho();
      this.sendSnap(id);
    }

    // ---- on the screen: who plays, and what the network is up to ----
    draw(ctx) {
      const S = this.S, u = G.u, L = S.L, UI = G.ui;
      if (!L) return;
      const x0 = L.map.x + 8 * u, y0 = L.map.y + 8 * u, fs = 11 * u;
      let y = y0;
      this.who.forEach((w, p) => {
        const nm = this.name(p) + (p === this.me ? say(' (DEG)', ' (YOU)') : '') + (w.left ? say(' · GIKK', ' · LEFT') : w.away ? say(' · BORTE', ' · AWAY') : '');
        const tw = UI.measure(ctx, nm, fs, 800) + 26 * u;
        UI.panel(ctx, x0, y, tw, 20 * u, 10 * u, 0.55);
        ctx.fillStyle = S.world.colors[p]; ctx.beginPath(); ctx.arc(x0 + 10 * u, y + 10 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
        UI.text(ctx, nm, x0 + 19 * u, y + 10.5 * u, { size: fs, weight: 800, color: w.left || w.away ? '#a8b0c8' : '#ffffff' });
        y += 23 * u;
      });
      let msg = null;
      if (this.stalled()) msg = [say('Venter på verten …', 'Waiting for the host …'), '#ffd0a0'];
      else if (!this.host && this.paused && !S.result) msg = [say('Verten har satt natta på pause', 'The host has paused the night'), '#dfe6ff'];
      if (msg) {
        const cx = L.map.x + L.map.w / 2, cy = L.map.y + L.map.h * 0.55, w = UI.measure(ctx, msg[0], 15 * u, 800) + 40 * u;
        UI.panel(ctx, cx - w / 2, cy - 20 * u, w, 40 * u, 14 * u, 0.8);
        UI.text(ctx, msg[0], cx, cy, { size: 15 * u, weight: 800, align: 'center', color: msg[1] });
      }
      this.notes.forEach((n, i) => {
        const a = Math.min(1, (4 - n.t) / 0.5), cx = L.map.x + L.map.w / 2, cy = L.map.y + L.map.h - 26 * u - i * 30 * u;
        const w = UI.measure(ctx, n.text, 13 * u, 800) + 30 * u;
        ctx.globalAlpha = Math.max(0, a);
        UI.panel(ctx, cx - w / 2, cy - 13 * u, w, 26 * u, 12 * u, 0.75);
        UI.text(ctx, n.text, cx, cy, { size: 13 * u, weight: 800, align: 'center', color: n.col });
        ctx.globalAlpha = 1;
      });
    }
  }
  G.Coop = Coop;

  // ---------- what the room tells the night (the play scene) ----------
  const S = G.scenes && G.scenes.play;
  if (!S) return;   // (node: the tools test the night on several devices without a screen)
  S.onNet = function (id, msg) { if (this.net) this.net.msg(id, msg); };
  S.onNetAway = function (seat) {
    const L = this.net;
    if (!L) return;
    if (seat < 0) { L.note(say('Mistet nettet – kobler til igjen …', 'Lost the network – reconnecting …'), '#ffb0a0'); return; }
    const p = L.seatAway(seat, true);
    if (p >= 0) L.note(L.name(p) + say(' mistet nettet – en hjelpenisse tar over så lenge', ' lost the network – a helper takes over meanwhile'));
  };
  S.onNetBack = function (seat, id) {
    const L = this.net;
    if (!L) return;
    const p = L.seatAway(seat, false);
    L.welcome(id);
    if (p >= 0) L.note(L.name(p) + say(' er tilbake', ' is back'), '#a6efb8');
  };
  S.onNetHostBack = function () { if (this.net) this.net.note(say('Tilbake på nett', 'Back online'), '#a6efb8'); };
  S.onNetLeave = function (seat) {
    const L = this.net;
    if (!L) return;
    const p = L.seatLeft(seat);
    if (p >= 0) L.note(L.name(p) + say(' gikk – en hjelpenisse vokter videre', ' left – a helper keeps watch'));
  };
  S.onNetLost = function (why) { G.setScene('net', { msg: (why === 'bye' ? G.NET_WHY.bye : G.NET_WHY.lost)() }); };
  S.onNetLobby = function () {};
  S.afterSnap = function () { this.closeSel(); };
})();
