'use strict';
/* NETGAME — the snowball war on several devices (each player on their own phone or tablet, net.js between them).
   The room: one device makes it and shows a four-digit code, up to three others type it in. The host sets up the
   battle as on one device (sides, CPU players, field, rules); every guest has one side and picks it ‹ ›.
   The battle: every device plays the same battle from the same settings (sim.js is exact: fixed steps, a seeded
   generator). The host's battle is the real one. Everything a player does is a command ({ k: 'walk' | 'jump' |
   'throw' | 'skip' | 'give' }); a guest sends its commands to the host, the host carries out each one at its next step
   and tells everyone which command came at which step (with the CPU players' and its own), and how far it has come.
   The guests play their battle up to there, a little behind (about a tenth of a second), with the commands at
   exactly the same steps, so the snowballs fly the same way everywhere. Where the arm points and how hard the
   player pulls (it changes nothing in the battle) goes by the fast channel and is only shown.
   Checks: at the start of every turn the host sends a fingerprint of its battle; a guest whose battle differs (or that
   has fallen far behind, or was away) gets an exact copy of the host's battle and plays on from there.
   Away: a player whose link goes down (a phone moving from wifi to the mobile network) keeps the seat for a while; a
   CPU player plays that side meanwhile, and when the player is back, the host sends the battle as it is now. A player
   who leaves is replaced by a CPU player for the rest of the battle. */
(function () {
  const G = window.G, DT = G.DT;
  const APP = 'luke7-krig';
  const NETV = 1;                 // the game's own version for the room (both must play the same battle)
  const say = G.say;
  const BUF = 12;                 // steps (of 1/120 s) a guest stays behind the host
  const CHUNK = 30000;            // characters per piece of a copy

  G.NET_WHY = KAL.en ? {
    notfound: (c) => 'Room ' + c + ' not found. Check the code, and that the host has it open.',
    full: () => 'The room is full.',
    busy: () => 'They are in the middle of a battle. Try again when it is over.',
    old: () => 'The host has another version of the game. Reload the page on both.',
    noconnect: () => 'Found the room but could not connect. Try on the same wifi.',
    lost: () => 'Lost contact with the host.',
    bye: () => 'The host closed the room.',
  } : {
    notfound: (c) => 'Fant ikke rom ' + c + '. Sjekk koden, og at verten har rommet åpent.',
    full: () => 'Rommet er fullt.',
    busy: () => 'De er midt i en kamp. Prøv igjen når den er ferdig.',
    old: () => 'Verten har en annen utgave av spillet. Last siden på nytt på begge.',
    noconnect: () => 'Fant rommet, men fikk ikke kontakt. Prøv på samme wifi.',
    lost: () => 'Mistet kontakten med verten.',
    bye: () => 'Verten stengte rommet.',
  };
  const playerName = (q, i) => (q && q.name) || say('SPILLER ', 'PLAYER ') + (i + 1);
  G.netPlayerName = playerName;
  const randSeed = () => (Math.random() * 1e9) >>> 0;
  const OPTS = ['per', 'hp', 'turnTime', 'sudden', 'wind', 'crates'];

  // ================= THE ROOM =================
  // seats: [{ kind: 'host' | 'guest' | 'cpu0' | 'cpu1' | 'cpu2' | 'off', f (side), name, gold, peer, away, was }]
  class Session {
    constructor(host) { this.host = host; this.seats = null; this.me = host ? 0 : -1; this.status = host ? 'open' : 'connecting'; this.err = null; this.code = ''; this.setup = null; this.battle = null; }
    static host() {
      const N = new Session(true), st = G.store.get('netsetup', {}) || {};
      const loc = G.store.get('setup', {}) || {};
      N.setup = { theme: st.theme || loc.theme || 'random', seed: randSeed() };
      for (const k of OPTS) N.setup[k] = st[k] != null ? st[k] : loc[k] != null ? loc[k] : { per: 3, hp: 100, turnTime: 45, sudden: 12, wind: 1, crates: true }[k];
      const fs = Array.isArray(st.f) && st.f.length === 4 ? st.f : ['nisse', 'troll', 'snomann', 'pepper'];
      const ks = Array.isArray(st.k) && st.k.length === 4 ? st.k : ['host', 'cpu1', 'off', 'off'];
      N.seats = fs.map((f, i) => ({ f: G.FACTIONS[f] ? f : G.FACTION_IDS[i], kind: i === 0 ? 'host' : /^(cpu[012]|off)$/.test(ks[i]) ? ks[i] : 'off' }));
      N.seats[0].name = KAL.NAME || ''; N.seats[0].gold = !!G.store.get('gold', false);
      if (N.active() < 2) N.seats[1].kind = 'cpu1';
      N.room = G.Net.host(APP, { max: 3, onPeer: (id) => N.peerIn(id), onMsg: (id, m) => N.msg(id, m), onLeave: (id) => N.peerOut(id), onAway: (id) => N.peerAway(id), onBack: (id) => N.peerBack(id) });
      N.code = N.room.code;
      return N;
    }
    static join(code) {
      const N = new Session(false);
      N.code = code;
      N.room = G.Net.join(APP, code, {
        onOpen: () => { N.status = 'waiting'; N.room.toHost({ t: 'me', v: NETV, name: KAL.NAME || '', gold: !!G.store.get('gold', false) }); },
        onMsg: (id, m) => N.msg(id, m), onLost: (why) => N.lostHost(why), onFail: (why) => N.failed(why), onAway: () => N.hostAway(), onBack: () => N.hostBack(),
      });
      return N;
    }
    active() { return this.seats.filter((q) => q.kind !== 'off').length; }
    seatOf(peer) { return this.seats ? this.seats.findIndex((q) => q.kind === 'guest' && q.peer === peer) : -1; }
    open() { return !!(this.room && this.room.mq && this.room.mq.some((m) => m.ok)); }
    guests() { return this.seats ? this.seats.filter((q) => q.kind === 'guest').length : 0; }
    save() { if (this.host) G.store.set('netsetup', Object.assign({}, this.setup, { seed: undefined, f: this.seats.map((q) => q.f), k: this.seats.map((q) => (q.kind === 'guest' ? q.was || 'cpu1' : q.kind)) })); }
    scene(fn, ...a) { const S = G.scene; if (S && S[fn]) S[fn](...a); }

    // ---- the host ----
    peerIn(id) {
      let i = this.seats.findIndex((q, k) => k > 0 && /^cpu/.test(q.kind));
      if (i < 0) i = this.seats.findIndex((q, k) => k > 0 && q.kind === 'off');
      if (i < 0 || this.room.locked) { this.room.send(id, { t: i < 0 ? 'nofree' : 'busy' }); return; }
      this.seats[i] = { kind: 'guest', f: this.seats[i].f, peer: id, name: '', was: this.seats[i].kind };
      G.audio.sfx('select');
      this.changed();
    }
    peerOut(id) {
      const i = this.seatOf(id);
      if (i < 0) return;
      const q = this.seats[i];
      this.seats[i] = { kind: q.was && q.was !== 'off' ? q.was : this.active() <= 2 ? 'cpu1' : 'off', f: q.f };
      this.changed();
      this.scene('onNetLeave', i);
    }
    peerAway(id) { const i = this.seatOf(id); if (i < 0) return; this.seats[i].away = true; this.changed(); this.scene('onNetAway', i); }
    peerBack(id) {
      const i = this.seatOf(id);
      if (i < 0) { this.peerIn(id); return; }
      this.seats[i].away = false;
      this.sendLobby();
      // the battle it is in may have ended while it was away: the host's scene tells it what is going on now
      if (this.battle && G.sceneName === 'play') this.scene('onNetBack', i, id);
      else this.room.send(id, { t: 'tolobby' });
    }
    lobbyFor(peer) {
      return { t: 'lobby', v: NETV, code: this.code, me: this.seatOf(peer), setup: this.setup, seats: this.seats.map((q) => ({ kind: q.kind, f: q.f, name: q.name || '', away: !!q.away })) };
    }
    sendLobby() { if (this.host) for (const id of this.room.peerIds()) this.room.send(id, this.lobbyFor(id)); }
    changed() { this.save(); this.sendLobby(); this.scene('onNetLobby'); }
    cycleFaction(i) { const q = this.seats[i], ids = G.FACTION_IDS; if (!q) return; q.f = ids[(ids.indexOf(q.f) + 1) % ids.length]; this.changed(); }
    cycleKind(i) {
      const q = this.seats[i];
      if (!q || q.kind === 'host' || q.kind === 'guest') return;
      const L = ['cpu0', 'cpu1', 'cpu2', 'off'];
      let k = (L.indexOf(q.kind) + 1) % L.length;
      if (L[k] === 'off' && this.active() <= 2) k = 0;
      q.kind = L[k];
      this.changed();
    }
    setOpt(k, v) { this.setup[k] = v; this.changed(); }
    newMap() { this.setup.seed = randSeed(); this.changed(); }
    // the battle: the settings every device builds it from, and who plays which side
    start(again) {
      if (this.active() < 2) return false;
      if (again) this.setup.seed = randSeed();
      const s = this.setup, TH = G.Maps.THEMES;
      const theme = s.theme === 'random' ? TH[s.seed % TH.length] : s.theme;
      const teams = [], who = [];
      this.seats.forEach((q, i) => {
        if (q.kind === 'off') return;
        const human = q.kind === 'host' || q.kind === 'guest';
        teams.push({ faction: q.f, color: i, ctrl: human ? 'human' : 'cpu', level: human ? 1 : +q.kind.slice(3), name: human ? playerName(q, i).slice(0, 14) : undefined, ammo: human && q.gold ? { gold: 1 } : undefined });
        who.push({ seat: i, human, away: !!q.away, left: false });
      });
      const cfg = { theme, seed: s.seed, teams, per: s.per, hp: s.hp, turnTime: s.turnTime, sudden: s.sudden, wind: s.wind, crates: s.crates };
      this.battle = { t: 'start', v: NETV, id: randSeed(), cfg, who };
      this.room.locked = true;
      this.room.broadcast(this.battle);
      this.save();
      G.setScene('play', { cfg: JSON.parse(JSON.stringify(cfg)), mode: 'net', net: this.battle });
      return true;
    }
    toLobby() {
      this.battle = null;
      this.room.locked = false;
      this.room.broadcast({ t: 'tolobby' });
      this.sendLobby();
      G.setScene('setup', { net: true });
    }

    // ---- both ----
    msg(id, m) {
      if (this.host) {
        if (m.t === 'me') {
          const i = this.seatOf(id);
          if (m.v !== NETV) { this.room.send(id, { t: 'old' }); return; }
          if (i >= 0) { this.seats[i].name = KAL.clean(String(m.name || '')).toLocaleUpperCase(KAL.en ? 'en' : 'nb'); this.seats[i].gold = !!m.gold; this.changed(); }
          return;
        }
        if (m.t === 'fac') { const i = this.seatOf(id); if (i >= 0 && !this.room.locked) this.cycleFaction(i); return; }
        this.scene('onNet', id, m);
        return;
      }
      switch (m.t) {
        case 'lobby':
          if (m.v !== NETV) { this.failed('old'); return; }
          this.seats = m.seats; this.me = m.me; this.setup = m.setup; this.code = m.code || this.code;
          if (this.status !== 'lobby') { this.status = 'lobby'; if (G.sceneName === 'net') G.setScene('setup', { net: true }); }
          this.scene('onNetLobby');
          break;
        case 'nofree': this.failed('full'); break;
        case 'busy': this.failed('busy'); break;
        case 'old': this.failed('old'); break;
        case 'start': {
          if (m.v !== NETV) { this.failed('old'); return; }
          // (sent again when we come back: the battle we are in goes on, and a copy of it follows)
          const sc = G.scene;
          if (G.sceneName === 'play' && sc.m && sc.m.net && sc.m.net.id === m.id) break;
          this.battle = m;
          G.setScene('play', { cfg: JSON.parse(JSON.stringify(m.cfg)), mode: 'net', net: m });
          break;
        }
        case 'tolobby': this.battle = null; if (this.status === 'lobby') G.setScene('setup', { net: true }); break;
        default: this.scene('onNet', id, m);
      }
    }
    hostAway() { this.awayNow = true; this.scene('onNetAway', -1); }
    hostBack() { this.awayNow = false; this.scene('onNetHostBack'); }
    lostHost(why) { this.status = 'lost'; this.err = why; this.awayNow = false; if (G.krig === this) G.krig = null; this.scene('onNetLost', why); }
    failed(why) { this.status = 'failed'; this.err = why; this.room.close(); if (G.krig === this) G.krig = null; this.scene('onNetFail', why); }
    close() { this.room.close(); if (G.krig === this) G.krig = null; }
  }
  G.KrigSession = Session;
  G.krig = null;

  // ================= THE BATTLE ON SEVERAL DEVICES =================
  // m: the Match; st: the start message. On the host the battle runs in real time and every command gets the step it
  // is carried out before; a guest plays up to where the host has said it is.
  class Lock {
    constructor(m, st) {
      const N = G.krig;
      this.m = m; this.b = m.b; this.N = N; this.host = !!(N && N.host); this.id = st.id;
      this.who = st.who.map((w) => Object.assign({}, w));
      this.mySeat = N ? N.me : -1;
      this.base = { t: this.b.T.t.slice(), c: this.b.T.c.slice() };
      this.acc = 0;
      // host
      this.queue = []; this.out = []; this.hs = []; this.sentT = 0; this.snapT = new Map(); this.snapN = 0; this.ended = false;
      // guest
      this.pend = []; this.safe = 0; this.hostH = new Map(); this.lastK = performance.now(); this.parts = null; this.wantSnap = false; this.askT = -9;
      this.aimT = 0; this.aimSig = '';
      this.stats = { desync: 0, snaps: 0, late: 0, ooo: 0 };
      G.lockStats = this.stats;
    }
    get room() { return this.N ? this.N.room : null; }
    mine(ti) { const w = this.who[ti]; return !!w && w.seat === this.mySeat; }
    // (host) who plays a side right now: 'host', a guest's id, or 'cpu' (a CPU side, or a player who is away or gone)
    ctrlOf(ti) {
      const w = this.who[ti];
      if (!w || !w.human || w.away || w.left) return 'cpu';
      const q = this.N.seats[w.seat];
      if (w.seat === 0) return 'host';
      return q && q.kind === 'guest' && q.peer ? q.peer : 'cpu';
    }
    aiPlays(ti) { return this.host && this.ctrlOf(ti) === 'cpu'; }
    away(ti) { const w = this.who[ti]; return !!w && (w.away || w.left); }

    // ---- commands ----
    cmd(c) {
      if (this.host) { this.queue.push({ c, from: c.src || 'host' }); delete c.src; return true; }
      if (this.room) this.room.toHost({ t: 'cmd', c });
      return true;
    }
    valid(q) {
      const b = this.b, c = q.c;
      if (q.from === 'sys') return true;
      if (c.k === 'give') return !b.over && this.who[c.ti] && this.ctrlOf(c.ti) === q.from;
      if (c.k === 'end' || c.k === 'gold') return false;
      const tm = b.team();
      if (!tm || c.turn !== b.turn) return false;
      return this.ctrlOf(tm.i) === q.from;
    }

    // ---- per frame ----
    step(dt) { if (this.host) this.hostStep(dt); else this.guestStep(dt); }
    hostStep(dt) {
      const b = this.b;
      this.acc += Math.min(dt, 0.1);
      let k = 0;
      while (this.acc >= DT && k < 30) {
        this.acc -= DT; k++;
        if (this.queue.length) {
          const q = this.queue;
          this.queue = [];
          for (const it of q) if (this.valid(it) && b.cmd(it.c)) this.out.push([b.n, it.c]);
        }
        b.tick();
        if (b.newTurn) { b.newTurn = false; this.hs.push([b.n, b.hash()]); }
        if (b.over && !this.overH) this.overH = [b.n, b.hash()];
      }
      const t = performance.now();
      if (this.out.length || this.hs.length || t - this.sentT > 40) {
        this.sentT = t;
        if (this.room) this.room.broadcast({ t: 'k', n: b.n, c: this.out, h: this.hs });
        this.out = []; this.hs = [];
      }
    }
    guestStep(dt) {
      const b = this.b, behind = this.safe - b.n;
      // a little behind the host: faster when further behind, a little slower when the margin is gone
      const rate = behind > BUF ? Math.min(4, 1 + (behind - BUF) / 24) : behind < BUF / 2 ? 0.85 : 1;
      this.acc += Math.min(dt, 0.1) * rate;
      let want = Math.floor(this.acc / DT);
      if (behind > 360) want = Math.max(want, Math.min(behind - BUF, 60));
      if (behind > 2400 && !this.wantSnap) this.askSnap();     // far behind (the screen was off): a copy is quicker
      let k = 0;
      while (k < want && b.n < this.safe) {
        while (this.pend.length && this.pend[0][0] <= b.n) {
          const [s, c] = this.pend.shift();
          if (s < b.n) { this.stats.late++; this.askSnap(); continue; }
          b.cmd(c);
        }
        b.tick(); k++;
        if (b.over && !this.overH) this.overH = [b.n, b.hash()];
        if (b.newTurn) {
          b.newTurn = false;
          const h = this.hostH.get(b.n);
          if (h != null) { this.hostH.delete(b.n); if (h !== b.hash()) { this.stats.desync++; G.log('net: astray at step ' + b.n); this.askSnap(); } }
        }
      }
      this.acc = G.clamp(this.acc - k * DT, 0, DT * 2);
      if (this.hostH.size > 64) for (const n of [...this.hostH.keys()]) if (n < b.n) this.hostH.delete(n);
    }
    askSnap() {
      const t = G.time;
      if (this.wantSnap && t - this.askT < 4) return;
      this.wantSnap = true; this.askT = t;
      if (this.room) this.room.toHost({ t: 'resync' });
    }
    // (guest) the host has stopped talking (its screen went off, or the network): shown after a moment
    stalled() { return !this.host && performance.now() - this.lastK > 2000; }
    behind() { return this.host ? 0 : this.safe - this.b.n; }

    // ---- messages ----
    msg(id, m) {
      if (this.host) {
        if (m.t === 'cmd' && m.c) this.queue.push({ c: m.c, from: id });
        else if (m.t === 'a') { const tm = this.b.team(); if (tm && this.ctrlOf(tm.i) === id) { this.room.broadcast(m, true, id); this.m.remoteAim(m); } }
        else if (m.t === 'resync') { const t = performance.now(); if (t - (this.snapT.get(id) || -1e9) > 1000) { this.snapT.set(id, t); this.sendSnap(id); } }
        return;
      }
      switch (m.t) {
        case 'k':
          this.lastK = performance.now();
          if (m.n < this.safe) this.stats.ooo++;
          for (const c of m.c) this.pend.push(c);
          for (const h of m.h) this.hostH.set(h[0], h[1]);
          if (m.n > this.safe) this.safe = m.n;
          break;
        case 'sp': {
          if (!this.parts || this.parts.id !== m.id) this.parts = { id: m.id, n: m.n, got: 0, d: [] };
          const P = this.parts;
          if (P.d[m.i] == null) { P.d[m.i] = m.d; P.got++; }
          if (P.got === P.n) { this.parts = null; this.applySnap(JSON.parse(P.d.join(''))); }
          break;
        }
        case 'a': this.m.remoteAim(m); break;
        case 'who': m.w.forEach((w, i) => { if (this.who[i]) { this.who[i].away = !!w.a; this.who[i].left = !!w.l; } }); break;
        default: break;
      }
    }
    sendSnap(id) {
      const s = JSON.stringify(this.b.snap(this.base)), n = Math.ceil(s.length / CHUNK), sid = ++this.snapN;
      for (let i = 0; i < n; i++) this.room.send(id, { t: 'sp', id: sid, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) });
      this.stats.snaps++;
      G.log('net: copy to ' + id + ' ' + (s.length / 1024).toFixed(0) + ' KB');
    }
    applySnap(s) {
      const b = this.b;
      b.applySnap(s, this.base);
      this.pend = this.pend.filter((p) => p[0] >= s.n);
      if (s.n > this.safe) this.safe = s.n;
      for (const n of [...this.hostH.keys()]) if (n <= s.n) this.hostH.delete(n);
      this.acc = 0; this.wantSnap = false; this.stats.snaps++;
      this.lastK = performance.now();
      this.m.afterSnap();
    }
    // ---- (host) players away, back and gone ----
    sendWho() { if (this.host && this.room) this.room.broadcast({ t: 'who', w: this.who.map((w) => ({ a: w.away ? 1 : 0, l: w.left ? 1 : 0 })) }); }
    teamOfSeat(i) { return this.who.findIndex((w) => w.seat === i); }
    seatAway(i, on) {
      const ti = this.teamOfSeat(i);
      if (ti < 0) return -1;
      this.who[ti].away = on;
      if (on) { this.queue.push({ c: { k: 'walk', d: 0 }, from: 'sys' }); }
      this.sendWho();
      return ti;
    }
    seatLeft(i) {
      const ti = this.teamOfSeat(i);
      if (ti < 0) return -1;
      this.who[ti].left = true; this.who[ti].away = false;
      this.queue.push({ c: { k: 'walk', d: 0 }, from: 'sys' });
      this.sendWho();
      return ti;
    }
    // (host) a guest is back: the battle it is in, as it is now
    welcome(id) {
      if (!this.room) return;
      this.room.send(id, this.N.battle);
      this.sendWho();
      this.sendSnap(id);
    }
    // (host) every player's side is out (given up, or beaten while CPU players fight on), or only one side is left
    // (the other gave up while it was not its turn): no need to wait for the end of the turn
    checkEnd() {
      const b = this.b;
      if (!this.host || this.ended || b.over || (b.phase !== 'start' && b.phase !== 'act')) return;
      const players = this.who.map((w, i) => (w.human && !w.left ? i : -1)).filter((i) => i >= 0);
      const sides = b.aliveTeams().filter((tm) => tm.ctrl !== 'none').length;
      if (sides > 1 && players.some((i) => b.living(b.teams[i]).length)) return;
      this.ended = true;
      this.queue.push({ c: { k: 'end' }, from: 'sys' });
    }
    // (host) the moon's gift: a golden ball for a player's side that has none
    gift(ti) { if (this.host && this.who[ti] && this.who[ti].human) this.queue.push({ c: { k: 'gold', ti }, from: 'sys' }); }
    // ---- where the arm points (only shown), at most 15 times a second ----
    sendAim(a) {
      const sig = a.f + ',' + a.e + ',' + a.p + ',' + a.w + ',' + a.d;
      const t = G.time;
      if (sig === this.aimSig || t - this.aimT < 0.066) return;
      this.aimSig = sig; this.aimT = t;
      a.t = 'a'; a.turn = this.b.turn;
      if (!this.room) return;
      if (this.host) this.room.broadcast(a, true); else this.room.toHost(a, true);
    }
  }
  G.Lock = Lock;
})();
