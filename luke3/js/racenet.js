'use strict';
/* NISSERENNET on several devices: the session (one room, from the lobby through the races until someone leaves) and
   the lobby scene. One device makes a room and shows a four-digit code, the others type it in (net.js finds the way
   between them). The host sets up the race and starts it; each guest has one seat (its colour) on its own screen;
   seats nobody has are CPU riders on the host, and so is the seat of a guest who drops out. The race itself is in
   racescenes.js: the host runs it, the guests follow it.
   A device that loses its link (a phone moving from wifi to the mobile network) keeps its seat for a while (net.js):
   on the host a CPU rider rides it meanwhile, and when the device is back it gets what it missed and rides on. */
(function () {
  const G = window.G;
  const UI = () => G.ui;
  // a new room name when the race's rules change (økt 28: the ski jump, leapfrog, landings): an older copy of the game
  // on another device never meets this one in a room, where the two races would drift apart
  const APP = 'luke3-renn-2';
  const say = (no, en) => KAL.t(no, en);
  const OWNER = { host: say('VERT', 'HOST'), local: say('HER', 'HERE'), cpu: 'CPU', guest: say('GJEST', 'GUEST') };
  const WHY = {
    notfound: (c) => say('Fant ikke rom ' + c + '. Sjekk koden, og at verten har rommet åpent.', 'Couldn’t find room ' + c + '. Check the code and that the room is open.'),
    full: () => say('Rommet er fullt.', 'The room is full.'),
    busy: () => say('De er midt i et renn. Prøv igjen når det er ferdig.', 'They’re in the middle of a race. Try again when it’s over.'),
    old: () => say('Verten har en annen utgave av spillet. Last siden på nytt på begge.', 'The host has another version of the game. Reload the page on both.'),
    noconnect: () => say('Fant rommet, men fikk ikke kontakt. Prøv på samme wifi.', 'Found the room, but couldn’t connect. Try on the same wifi.'),
    lost: () => say('Mistet kontakten med verten.', 'Lost contact with the host.'),
  };
  const RW = () => G.raceWords;                // KJØR! and the race modes (racescenes.js)

  // ---------- the session ----------
  class Session {
    constructor(host) { this.host = host; this.seats = null; this.me = -1; this.status = host ? 'open' : 'connecting'; this.err = null; this.code = ''; }
    static host(cfg) {
      const S = new Session(true);
      S.mode = cfg.mode; S.level = cfg.level; S.guestN = 0;
      S.seats = [0, 1, 2, 3].map((i) => ({ kind: cfg.humans[i] ? 'local' : 'cpu', peer: null, sled: cfg.sleds[i], n: 0 }));
      if (!S.seats.some((q) => q.kind === 'local')) S.seats[0].kind = 'local';
      S.cup = G.newRaceCup(S.mode);
      S.room = G.Net.host(APP, { max: 3, onPeer: (id) => S.peerIn(id), onMsg: (id, m) => S.msg(id, m), onLeave: (id) => S.peerOut(id), onAway: (id) => S.peerAway(id), onBack: (id) => S.peerBack(id) });
      S.code = S.room.code;
      return S;
    }
    static join(code) {
      const S = new Session(false);
      S.code = code;
      S.room = G.Net.join(APP, code, { onOpen: () => { S.status = 'waiting'; }, onMsg: (id, m) => S.msg(id, m), onLost: (why) => S.lostHost(why), onFail: (why) => S.failed(why), onAway: () => S.hostAway(), onBack: () => S.hostBack() });
      return S;
    }
    // the seats played on this device
    mySeats() { return this.host ? [0, 1, 2, 3].filter((i) => this.seats[i].kind === 'local') : this.me >= 0 ? [this.me] : []; }
    seatOf(peer) { return this.seats ? this.seats.findIndex((q) => q.kind === 'guest' && q.peer === peer) : -1; }
    open() { return !!(this.room && this.room.mq && this.room.mq.some((m) => m.ok)); }

    // ---- host ----
    peerIn(id) {
      const i = this.seats.findIndex((q) => q.kind === 'cpu');
      if (i < 0 || this.room.locked) { this.room.send(id, { t: i < 0 ? 'nofree' : 'busy' }); return; }
      this.seats[i] = { kind: 'guest', peer: id, sled: this.seats[i].sled, n: ++this.guestN };
      G.audio.sfx('select');
      this.sendLobby();
    }
    peerOut(id) {
      const i = this.seatOf(id);
      if (i < 0) return;
      this.seats[i] = { kind: 'cpu', peer: null, sled: this.seats[i].sled, n: 0 };
      this.sendLobby();
      if (G.scene && G.scene.onNetLeave) G.scene.onNetLeave(i);
    }
    // a guest's link went down: its seat waits for it
    peerAway(id) {
      const i = this.seatOf(id);
      if (i < 0) return;
      this.seats[i].away = true;
      this.sendLobby();
      if (G.scene && G.scene.onNetAway) G.scene.onNetAway(i);
    }
    // ... and it is back: the lobby, and what the scene has to tell it
    peerBack(id) {
      const i = this.seatOf(id);
      if (i < 0) { this.peerIn(id); return; }
      this.seats[i].away = false;
      this.sendLobby();
      if (G.scene && G.scene.onNetBack) G.scene.onNetBack(i, id);
    }
    lobbyFor(peer) {
      return { t: 'lobby', seats: this.seats.map((q) => ({ k: q.kind === 'local' ? 'host' : q.kind, sled: q.sled, n: q.n, a: q.away ? 1 : 0 })), me: this.seatOf(peer), mode: this.mode, level: this.level, code: this.code };
    }
    sendLobby() { if (this.host) for (const id of this.room.peerIds()) this.room.send(id, this.lobbyFor(id)); }
    setSled(i, id) { this.seats[i].sled = id; this.sendLobby(); }
    newCup() { this.cup = G.newRaceCup(this.mode); }
    startRace() {
      const P = G.raceStartPlan(this.cup);
      const m = { t: 'start', seed: P.seed, track: P.track, grid: P.grid, sleds: this.seats.map((q) => q.sled), kinds: this.seats.map((q) => q.kind), level: this.level, cup: this.cup, at: this.room.now() + 3000 };
      this.room.locked = true;
      this.startMsg = m;
      this.room.broadcast(m);
      G.setScene('race', { net: m });
    }
    toLobby() {
      this.room.locked = false;
      this.room.broadcast({ t: 'tolobby' });
      this.sendLobby();
      G.setScene('raceNet', {});
    }

    // ---- both ----
    msg(id, m) {
      if (this.host) {
        if (m.t === 'sled') { const i = this.seatOf(id); if (i >= 0 && G.SLEDS[m.id] && !this.room.locked) this.setSled(i, m.id); return; }
        if (G.scene && G.scene.onNet) G.scene.onNet(id, m);
        return;
      }
      switch (m.t) {
        case 'lobby':
          this.seats = m.seats; this.me = m.me; this.mode = m.mode; this.level = m.level;
          if (this.status !== 'lobby') {
            this.status = 'lobby';
            // the sled this guest rode last time
            const pref = G.store.get('raceNetSled', null);
            if (this.me >= 0 && pref && G.SLEDS[pref] && pref !== this.seats[this.me].sled) { this.seats[this.me].sled = pref; this.room.toHost({ t: 'sled', id: pref }); }
          }
          break;
        case 'nofree': this.failed('full'); break;
        case 'busy': this.failed('busy'); break;
        case 'start':
          // (sent again when we come back: the race we are in already goes on)
          if (G.sceneName === 'race' && G.scene.net === this && G.scene.at === m.at) break;
          G.setScene('race', { net: m });
          break;
        case 'tolobby': G.setScene('raceNet', {}); break;
        default: if (G.scene && G.scene.onNet) G.scene.onNet(id, m);
      }
    }
    hostAway() { this.awayNow = true; if (G.scene && G.scene.onNetAway) G.scene.onNetAway(-1); }
    hostBack() { this.awayNow = false; if (G.scene && G.scene.onNetHostBack) G.scene.onNetHostBack(); }
    lostHost(why) {
      this.status = 'lost'; this.err = why; this.awayNow = false;
      if (G.raceNet === this) G.raceNet = null;
      if (G.scene && G.scene.onNetLost) G.scene.onNetLost(why);
    }
    failed(why) {
      this.status = 'failed'; this.err = why;
      this.room.close();
      if (G.raceNet === this) G.raceNet = null;
      if (G.scene && G.scene.onNetFail) G.scene.onNetFail(why);
    }
    close() { this.room.close(); if (G.raceNet === this) G.raceNet = null; }
  }
  G.RaceSession = Session;
  G.raceNet = null;

  // ================= THE LOBBY =================
  // views: menu (make a room or join one), code (type the code), connecting, host, guest
  G.scenes.raceNet = G.menuScene({
    enter(p) {
      p = p || {};
      if (p.back) this.backTo = p.back;
      if (!this.backTo) this.backTo = 'title';
      this.msg = null; this.sig = '';
      G.attract.ensure();
      G.audio.ensureSong(G.music.title);
      G.audio.quiet();
      const N = G.raceNet;
      this.view = !N ? 'menu' : N.host ? 'host' : N.status === 'lobby' ? 'guest' : 'connecting';
      if (!G.Net.supported()) this.msg = say('Denne nettleseren kan dessverre ikke spille på nett.', 'Sorry, this browser can’t play online.');
      this.code = '';
      this.focus = null;
      this.layout();
    },
    onResize() { this.layout(); },
    go(view, msg) { this.view = view; this.msg = msg || null; this.focus = null; this.layout(); },
    leave() {
      if (G.raceNet) G.raceNet.close();
      if (this.view === 'code' || this.view === 'connecting' || this.view === 'host' || this.view === 'guest') this.go('menu');
      else G.setScene(this.backTo);
    },
    onBack() { this.leave(); },
    makeRoom() {
      if (!G.Net.supported()) return;
      G.raceNet = Session.host(G.loadRaceSetup());
      this.go('host');
    },
    joinRoom() {
      if (this.code.length !== 4) return;
      G.raceNet = Session.join(this.code);
      this.go('connecting');
    },
    // ---- messages from the session ----
    onNetFail(why) { this.go('code', (WHY[why] || WHY.noconnect)(this.code)); },
    onNetLost() { this.go('menu', WHY.lost()); },
    onNetLeave() { this.layout(); },
    // (host) a guest is back: it may still be in a race that ended while it was away
    onNetBack(i, id) { G.raceNet.room.send(id, { t: 'tolobby' }); },

    update(dt) {
      G.attract.update(dt);
      const N = G.raceNet;
      if (this.view === 'connecting' && N && N.status === 'lobby') this.go('guest');
      // the seats change as guests come and go: lay the buttons out again
      if (N && N.seats && (this.view === 'host' || this.view === 'guest')) {
        const sig = N.seats.map((q) => (q.kind || q.k) + q.sled).join() + N.me;
        if (sig !== this.sig) { this.sig = sig; this.layout(); }
      }
    },
    onPointerDown(ptr) { this.menuDown(ptr); },
    onPointerUp(ptr, c) { this.menuUp(ptr, c); },
    onKey(code, down) {
      if (!down) return;
      if (code === 'Escape' || (code === 'Backspace' && this.view !== 'code')) { G.audio.sfx('back'); this.leave(); return; }
      if (this.view === 'code') {
        const d = /^(Digit|Numpad)(\d)$/.exec(code);
        if (d) { this.digit(d[2]); return; }
        if (code === 'Backspace') { this.code = this.code.slice(0, -1); this.msg = null; return; }
        if ((code === 'Enter' || code === 'NumpadEnter') && this.code.length === 4) { this.joinRoom(); return; }
      }
      this.menuKey(code, down);
    },
    digit(d) {
      if (this.code.length >= 4) return;
      this.code += d; this.msg = null;
      G.audio.sfx('blip');
      if (this.code.length === 4) this.joinRoom();
    },

    // ---------- layout ----------
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe, N = G.raceNet;
      const b = [];
      const back = (label) => ({ x: s.l + 12 * u, y: s.t + 12 * u, w: 120 * u, h: 44 * u, label: label || 'BACK', icon: 'back', sfx: 'back', action: () => this.leave() });
      if (this.view === 'menu') {
        b.push(back());
        const bw = Math.min(300 * u, W - 40), bh = 56 * u, x = (W - bw) / 2;
        const y = G.portrait ? H * 0.56 : Math.max(H * 0.56, s.t + 200 * u);
        b.push({ x, y, w: bw, h: bh, label: say('LAG ROM', 'MAKE A ROOM'), icon: 'flag', primary: true, big: true, action: () => this.makeRoom() });
        b.push({ x, y: y + bh + 12 * u, w: bw, h: bh, label: say('BLI MED', 'JOIN'), icon: 'net', big: true, action: () => this.go('code') });
        this.focus = this.focus == null ? 1 : this.focus;
      } else if (this.view === 'code') {
        b.push(back());
        const K = this.keypad();
        const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'];
        keys.forEach((k, i) => {
          const x = K.x + (i % 3) * (K.k + K.g), y = K.y + Math.floor(i / 3) * (K.k + K.g);
          const o = { x, y, w: K.k, h: K.k, label: k, fs: K.k * 0.38 };
          if (k === '⌫') Object.assign(o, { sfx: 'back', action: () => { this.code = this.code.slice(0, -1); this.msg = null; } });
          else if (k === 'OK') Object.assign(o, { primary: true, label: () => (this.code.length === 4 ? 'OK' : '·'), action: () => this.joinRoom() });
          else o.action = () => this.digit(k);
          b.push(o);
        });
        this.focus = this.focus == null ? 1 : this.focus;
      } else if (this.view === 'connecting') {
        const bw = Math.min(260 * u, W - 40);
        b.push({ x: (W - bw) / 2, y: H * 0.62, w: bw, h: 50 * u, label: say('AVBRYT', 'CANCEL'), icon: 'back', sfx: 'back', action: () => this.leave() });
      } else if (N && N.seats) {
        this.lobbyButtons(b, N, back);
      }
      this.buttons = b;
      if (this.focus == null || this.focus >= b.length) { const k = b.findIndex((q) => q.primary); this.focus = k < 0 ? 0 : k; }
    },
    keypad() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      if (G.portrait) {
        const top = H * 0.4, g = 10 * u, k = Math.min(78 * u, (W - s.l - s.r - 40 * u - 2 * g) / 3, (H - s.b - 16 * u - top - 3 * g) / 4);
        return { x: (W - 3 * k - 2 * g) / 2, y: top, k, g, bx: W / 2, by: H * 0.28 };
      }
      const g = 9 * u, k = Math.min(72 * u, (H - s.t - s.b - 40 * u - 3 * g) / 4);
      const x = Math.max(W * 0.55, W - s.r - 40 * u - 3 * k - 2 * g);
      return { x, y: (H - 4 * k - 3 * g) / 2 + 10 * u, k, g, bx: x / 2 + s.l / 2, by: H * 0.5 };
    },
    lobbyButtons(b, N, back) {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const L = (this.L = G.scenes.raceSetup.cards());
      const host = N.host;
      if (G.portrait) b.push(back(host ? say('STENG', 'CLOSE') : say('FORLAT', 'LEAVE')));
      const bh = Math.min(46 * u, L.ch * 0.2);
      for (const st of G.SEATS) {
        const [cx, cy] = L.pos[st.corner], i = st.id, q = N.seats[i];
        const kind = q.kind || q.k;
        // the host can move a seat between this device and a CPU rider; a guest's seat is the guest's
        const mineHere = host ? kind !== 'guest' : i === N.me;
        if (host && kind !== 'guest') {
          b.push({ x: cx + L.cw * 0.54, y: cy + 8 * u, w: L.cw * 0.46 - 8 * u, h: bh, fs: Math.min(14 * u, bh * 0.4), seat: i, on: true,
            label: () => OWNER[N.seats[i].kind], action: () => { N.seats[i].kind = N.seats[i].kind === 'cpu' ? 'local' : 'cpu'; N.sendLobby(); } });
        }
        if (!mineHere) continue;
        const py = cy + bh + 14 * u, ph = L.ch - bh - 14 * u - Math.min(64 * u, L.ch * 0.34);
        const aw = Math.min(40 * u, L.cw * 0.16);
        const cyc = (d) => () => {
          const o = G.SLED_ORDER, k = o.indexOf(N.seats[i].sled), id = o[(k + d + o.length) % o.length];
          G.audio.sfx('equip');
          if (host) N.setSled(i, id);
          else { N.seats[i].sled = id; N.room.toHost({ t: 'sled', id }); G.store.set('raceNetSled', id); }
        };
        b.push({ x: cx + 6 * u, y: py + ph / 2 - aw / 2, w: aw, h: aw, label: '‹', fs: aw * 0.7, round: true, action: cyc(-1), seat: i });
        b.push({ x: cx + L.cw - aw - 6 * u, y: py + ph / 2 - aw / 2, w: aw, h: aw, label: '›', fs: aw * 0.7, round: true, action: cyc(1), seat: i });
        b.push({ x: cx + aw + 10 * u, y: py, w: L.cw - 2 * aw - 20 * u, h: ph, ghost: true, label: '', action: cyc(1), seat: i });
      }
      if (!host) {
        if (!G.portrait) { const w = L.colW - 16 * u; b.push({ x: L.colX + 8 * u + w * 0.15, y: H - s.b - 70 * u, w: w * 0.7, h: 44 * u, label: say('FORLAT', 'LEAVE'), icon: 'back', sfx: 'back', action: () => this.leave() }); }
        return;
      }
      const mode = () => RW().mode(N.mode === 'cup');
      const setMode = () => { N.mode = N.mode === 'cup' ? 'single' : 'cup'; N.newCup(); N.sendLobby(); };
      const level = () => 'CPU: ' + G.RACE_LEVELS[N.level].name;
      const setLevel = () => { N.level = (N.level + 1) % 3; N.sendLobby(); };
      const go = () => { const c = G.loadRaceSetup(); c.mode = N.mode; c.level = N.level; G.store.set('race', c); N.newCup(); N.startRace(); };
      if (!G.portrait) {
        const x = L.colX + 8 * u, w = L.colW - 16 * u, h = 44 * u, gap = 9 * u;
        let y = H - s.b - 14 * u - 44 * u - 56 * u - 2 * h - 3 * gap - 8 * u;
        b.push({ x, y, w, h, fs: 13 * u, icon: 'trophy', label: mode, action: setMode }); y += h + gap;
        b.push({ x, y, w, h, fs: 13 * u, label: level, action: setLevel }); y += h + gap + 8 * u;
        b.push({ x, y, w, h: 56 * u, big: true, primary: true, icon: 'play', label: RW().go, action: go }); y += 56 * u + gap;
        b.push({ x: x + w * 0.15, y, w: w * 0.7, h: 40 * u, label: say('STENG ROMMET', 'CLOSE THE ROOM'), fs: 12 * u, icon: 'back', sfx: 'back', action: () => this.leave() });
      } else {
        const y0 = L.bottom + 30 * u, w2 = (W - s.l - s.r - 30 * u) / 2, h = 42 * u;
        b.push({ x: s.l + 10 * u, y: y0, w: w2, h, fs: 12 * u, label: () => RW().mode(N.mode === 'cup', true), action: setMode });
        b.push({ x: s.l + 20 * u + w2, y: y0, w: w2, h, fs: 12 * u, label: level, action: setLevel });
        b.push({ x: s.l + 10 * u, y: y0 + h + 10 * u, w: W - s.l - s.r - 20 * u, h: 52 * u, big: true, primary: true, icon: 'play', label: RW().go, action: go });
      }
    },

    // ---------- drawing ----------
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, t = G.sceneTime, N = G.raceNet;
      G.attract.draw(ctx);
      UI().dim(ctx, 0.6);
      // a heading: centred, but beside the BACK button (not under it) on a narrow screen
      const title = (txt, y) => {
        const top = y < s.t + 70 * u, room = top ? W - s.l - s.r - 150 * u : W - 40 * u;
        const sz = UI().fitSize(ctx, txt, 26 * u, room - txt.length * 2, 900), tw = UI().measure(ctx, txt, sz, 900) + txt.length * 2;
        UI().text(ctx, txt, top ? Math.max(W / 2, s.l + 140 * u + tw / 2) : W / 2, y, { size: sz, weight: 900, align: 'center', spacing: 2 });
      };
      const line = (txt, y, o) => UI().text(ctx, txt, (o && o.x) || W / 2, y, Object.assign({ size: UI().fitSize(ctx, txt, 14 * u, ((o && o.w) || W) - 40 * u, 700), weight: 700, align: 'center', color: '#c8d4ff' }, o || {}));
      if (this.view === 'menu') {
        title(say('NISSERENNET PÅ NETT', 'ELF RACE ONLINE'), s.t + 34 * u);
        const y = this.buttons[1].y - 132 * u;
        line(say('Hver på sin mobil eller sitt nettbrett – helst på samme wifi.', 'Each on your own phone or tablet – best on the same wifi.'), y);
        line(say('Over internett går det også, når alle har egen IP-adresse.', 'It works over the internet too, when everyone has their own IP address.'), y + 26 * u);
        line(say('Én lager rom – de andre blir med med koden.', 'One makes a room – the others join with the code.'), y + 52 * u);
        line(say('Plassene ingen har, kjøres av CPU.', 'Seats nobody takes are raced by the CPU.'), y + 78 * u, { color: '#a8b4e0', size: 12 * u });
        // (a message from the last room: a line above the others, clear of the heading on a low screen)
        if (this.msg) line(this.msg, y - 28 * u, { color: '#ffb0a0', weight: 800 });
      } else if (this.view === 'code') {
        const K = this.keypad();
        title(say('BLI MED', 'JOIN'), s.t + 34 * u);
        line(say('Skriv romkoden fra verten', 'Type the room code from the host'), K.by - 64 * u, { x: K.bx, w: G.portrait ? W : K.x * 2 });
        const bw = 54 * u, bh = 66 * u, gap = 12 * u, x0 = K.bx - (4 * bw + 3 * gap) / 2;
        for (let i = 0; i < 4; i++) {
          const x = x0 + i * (bw + gap), on = i === this.code.length;
          UI().fillRR(ctx, x, K.by - bh / 2, bw, bh, 10 * u, 'rgba(8,14,44,0.8)', on && Math.sin(t * 6) > 0 ? '#ffd36a' : 'rgba(170,200,255,0.4)', on ? 2 : 1);
          if (this.code[i]) UI().text(ctx, this.code[i], x + bw / 2, K.by + 2 * u, { size: 38 * u, weight: 900, align: 'center' });
        }
        if (this.msg) line(this.msg, K.by + bh / 2 + 30 * u, { x: K.bx, w: G.portrait ? W : K.x * 2, color: '#ffb0a0', weight: 800 });
      } else if (this.view === 'connecting') {
        title(say('ROM ', 'ROOM ') + this.code, H * 0.36);
        const dots = '.'.repeat(1 + (Math.floor(t * 3) % 3));
        line(say('Kobler til verten ', 'Connecting to the host ') + dots, H * 0.36 + 44 * u);
      } else if (N && N.seats) this.renderLobby(ctx, N);
      for (let k = 0; k < this.buttons.length; k++) {
        const b = this.buttons[k];
        const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
        if (b.ghost) { if (kb && k === this.focus) UI().fillRR(ctx, b.x, b.y, b.w, b.h, 12 * u, 'rgba(255,211,106,0.06)', '#ffd36a', 2); continue; }
        UI().button(ctx, b, this.pressedBtn === b, kb && k === this.focus);
      }
    },
    renderLobby(ctx, N) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, t = G.sceneTime, L = this.L, host = N.host;
      // the room code, big
      if (G.portrait) {
        UI().text(ctx, say('ROM ', 'ROOM ') + N.code, W / 2 + 40 * u, s.t + 34 * u, { size: 28 * u, weight: 900, align: 'center', spacing: 4, color: '#ffe08a' });
      } else {
        const cx = W / 2;
        UI().text(ctx, say('PÅ NETT', 'ONLINE'), cx, s.t + 30 * u, { size: 14 * u, weight: 900, align: 'center', spacing: 3, color: '#c8d4ff' });
        UI().text(ctx, say('ROM', 'ROOM'), cx, s.t + 58 * u, { size: 12 * u, weight: 900, align: 'center', spacing: 3, color: '#a8b4e0', shadow: false });
        UI().text(ctx, N.code, cx, s.t + 92 * u, { size: UI().fitSize(ctx, N.code, 48 * u, L.colW - 10 * u, 900), weight: 900, align: 'center', spacing: 8, color: '#ffe08a' });
      }
      // who is here, and what happens now
      const guests = N.seats.filter((q) => (q.kind || q.k) === 'guest').length;
      let info, sub;
      if (host) {
        info = !N.open() ? say('Åpner rommet …', 'Opening the room …') : guests ? guests + (guests === 1 ? say(' gjest er med', ' guest has joined') : say(' gjester er med', ' guests have joined')) : say('Venter på gjester …', 'Waiting for guests …');
        sub = say('De andre: PÅ NETT → BLI MED → ', 'The others: ONLINE → JOIN → ') + N.code;
      } else {
        info = N.awayNow ? say('Mistet nettet – kobler til igjen … ', 'Lost the network – reconnecting … ') + Math.ceil(N.room.awayLeft()) + ' s' : say('Venter på at verten starter …', 'Waiting for the host to start …');
        sub = N.me >= 0 ? say('Du er ', 'You are ') + G.SEATS[N.me].name : '';
      }
      const a = 0.65 + 0.35 * Math.sin(t * 3);
      if (G.portrait) {
        UI().text(ctx, info, W / 2, L.bottom + 10 * u, { size: 13 * u, weight: 800, align: 'center', color: '#ffffff', alpha: host && guests ? 1 : a });
        if (!host) {
          UI().text(ctx, sub, W / 2, L.bottom + 34 * u, { size: 15 * u, weight: 900, align: 'center', color: N.me >= 0 ? G.SEATS[N.me].light : '#ffffff' });
        } else UI().text(ctx, sub, W / 2, s.t + 62 * u - 8 * u, { size: UI().fitSize(ctx, sub, 11 * u, W - 40 * u, 800), weight: 800, align: 'center', color: '#c8d4ff', shadow: false });
      } else {
        const y = s.t + 128 * u;
        UI().text(ctx, info, W / 2, y, { size: UI().fitSize(ctx, info, 13 * u, L.colW, 800), weight: 800, align: 'center', color: '#ffffff', alpha: host && guests ? 1 : a });
        UI().text(ctx, sub, W / 2, y + 22 * u, { size: UI().fitSize(ctx, sub, host ? 11 * u : 16 * u, L.colW, 800), weight: host ? 800 : 900, align: 'center', color: !host && N.me >= 0 ? G.SEATS[N.me].light : '#c8d4ff', shadow: false });
      }
      // the four seats
      for (const st of G.SEATS) {
        const i = st.id, q = N.seats[i], kind = q.kind || q.k;
        const you = host ? kind === 'local' : i === N.me;
        let hint = null;
        if (host) hint = kind === 'local' ? (N.mySeats().length > 1 ? say('PÅ DENNE · HJØRNE ', 'HERE · CORNER ') + { bl: '↙', br: '↘', tl: '↖', tr: '↗' }[st.corner] : say('DEG', 'YOU')) : kind === 'guest' ? say('PÅ ENHET ', 'ON DEVICE ') + (q.n + 1) : null;
        else hint = you ? say('DEG · TRYKK HVOR SOM HELST', 'TAP ANYWHERE') : kind === 'host' ? say('VERTEN', 'THE HOST') : kind === 'guest' ? say('PÅ EN ANNEN ENHET', 'ON ANOTHER DEVICE') : null;
        G.raceSeatCard(ctx, L, st, q.sled, t, hint);
        // an owner tag where the host has no button
        if (!(host && kind !== 'guest')) {
          const [cx, cy] = L.pos[st.corner], bh = Math.min(46 * u, L.ch * 0.2);
          const lab = you ? say('DEG', 'YOU') : (q.away || q.a) ? say('BORTE …', 'AWAY …') : OWNER[kind], w = L.cw * 0.46 - 8 * u;
          UI().fillRR(ctx, cx + L.cw * 0.54, cy + 8 * u, w, bh, bh / 2.4, you ? 'rgba(255,211,74,0.22)' : 'rgba(255,255,255,0.08)', you ? '#ffd34a' : 'rgba(170,200,255,0.35)', 1.5);
          UI().text(ctx, lab, cx + L.cw * 0.54 + w / 2, cy + 8 * u + bh / 2 + 1, { size: Math.min(14 * u, bh * 0.4), weight: 900, align: 'center', color: you ? '#ffe08a' : '#c8d4ff', shadow: false });
        }
      }
    },
  });
})();
