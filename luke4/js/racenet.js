'use strict';
/* ON THE NET: a race on one leg on several devices (or against CPU drivers): the session, the lobby and the race.
   One device makes a room and shows a four-digit code; the others (up to three) type it in. Everyone brings their own
   name, car and colour; the host picks the leg, traffic on or off and who drives the empty seats (a CPU driver, or
   nobody), and starts. The grid is drawn by lot. Every device drives its own car in its own simulation with its own
   traffic (the controls feel exactly as alone) and tells the host where it is 20 times a second; the host sends
   everyone's place to everyone (its own car and the CPU cars, which it drives, included). The others are drawn where
   they are now (the last message carried forward by their speed, eased in), in their own car and colour, with their
   name over them. Cars nudge each other (each device moves only its own car), they never crash into each other.
   Each one counts its own time from the start; the race ends when everyone is over the line, or 45 seconds after the
   first one. Text in both languages (KAL.t).
   A device that loses its link (a phone moving from wifi to the mobile network) keeps its seat for a while (net.js):
   it drives on alone, the others do not see its car, and when it is back the host sends what it missed (the start, who
   is over the line, who has left, the result) and the guest says again what the host missed (its finish). */
(function () {
  const G = window.G;
  const UI = () => G.ui;
  const L_ = (no, en) => KAL.t(no, en);
  const APP = 'luke4-race';
  const SNAP = 0.05;      // s between position messages
  const LAST = 45;        // s after the first one over the line, the race closes
  const STALE = 1000;     // ms without a message: that car is not solid (it may be far ahead by now)
  const START = 4500;     // ms from KJØR! to the start
  const TAGS = ['#ffcf5a', '#7ab8ff', '#7dffa8', '#ff8ad0'];
  const CPU_NAMES = [['NISSEN', 'SANTA'], ['REVEN', 'THE FOX'], ['ELGEN', 'THE MOOSE'], ['GAUPA', 'THE LYNX']];
  const WHY = {
    notfound: (c) => L_('Fant ikke rom ' + c + '. Sjekk koden, og at verten har rommet åpent.', 'Could not find room ' + c + '. Check the code, and that the host has the room open.'),
    full: () => L_('Rommet er fullt.', 'The room is full.'),
    busy: () => L_('De er midt i et løp. Prøv igjen når det er ferdig.', 'They are in the middle of a race. Try again when it is over.'),
    old: () => L_('Verten har en annen utgave av spillet. Last siden på nytt på begge.', 'The host has another version of the game. Reload the page on both.'),
    noconnect: () => L_('Fant rommet, men fikk ikke kontakt. Prøv på samme wifi.', 'Found the room, but could not connect. Try on the same wifi.'),
    lost: () => L_('Mistet kontakten med verten.', 'Lost the connection to the host.'),
    bye: () => L_('Verten stengte rommet.', 'The host closed the room.'),
  };
  const ordinal = (k) => L_(k + '. PLASS', k + (k === 1 ? 'ST' : k === 2 ? 'ND' : k === 3 ? 'RD' : 'TH') + ' PLACE');
  const fmt = (s) => G.fmtTime(s, 2);
  // this device's player: the name from the calendar, the car and colour from the garage
  const myName = () => KAL.NAME || L_('SPILLER', 'PLAYER');
  const myCar = () => {
    const S = G.settings, spec = G.CARS[S.car] || G.CARS[0], ci = S.colors[spec.id] != null ? S.colors[spec.id] : 0;
    return { car: spec.id, color: (spec.colors[ci] || spec.colors[0])[1] };
  };
  const colorName = (spec, hex) => { const c = spec.colors.find((q) => q[1] === hex) || spec.colors[0]; return G.colorName ? G.colorName(c) : c[0]; };
  // a seat as the others see it ('host', 'guest', 'cpu', 'off'), from this device: you / host / guest / CPU / off
  const who = (k, i, me) => (i === me ? L_('DEG', 'YOU') : k === 'host' || k === 'local' ? L_('VERTEN', 'HOST') : k === 'guest' ? L_('GJEST', 'GUEST') : k === 'cpu' ? 'CPU' : L_('AV', 'OFF'));

  // ================= THE SESSION =================
  class Session {
    constructor(host) { this.host = host; this.seats = null; this.me = host ? 0 : -1; this.status = host ? 'open' : 'connecting'; this.err = null; this.code = ''; this.guestN = 0; this.told = false; }
    static host() {
      const N = new Session(true), st = G.store.get('net', {}) || {};
      N.leg = G.LEGS[st.leg] ? st.leg : 'oslo';
      N.traffic = st.traffic !== false;
      N.cpu = st.cpu === 0 ? 0 : 1;
      const cpu = Array.isArray(st.seats) ? st.seats : ['cpu', 'cpu', 'off'];
      N.seats = [Object.assign({ kind: 'local', name: myName() }, myCar())].concat([1, 2, 3].map((i) => N.cpuSeat(i, cpu[i - 1] === 'off' ? 'off' : 'cpu')));
      N.room = G.Net.host(APP, { max: 3, onPeer: (id) => N.peerIn(id), onMsg: (id, m) => N.msg(id, m), onLeave: (id) => N.peerOut(id), onAway: (id) => N.peerAway(id), onBack: (id) => N.peerBack(id) });
      N.code = N.room.code;
      return N;
    }
    static join(code) {
      const N = new Session(false);
      N.code = code;
      N.room = G.Net.join(APP, code, { onOpen: () => { N.status = 'waiting'; }, onMsg: (id, m) => N.msg(id, m), onLost: (why) => N.lostHost(why), onFail: (why) => N.failed(why), onAway: () => N.hostAway(), onBack: () => N.hostBack() });
      return N;
    }
    // a CPU driver: its own name, and a car that is not the host's
    cpuSeat(i, kind) {
      const spec = G.CARS[((G.settings.car | 0) + i) % G.CARS.length];
      return { kind, name: CPU_NAMES[i - 1][KAL.en ? 1 : 0], car: spec.id, color: spec.colors[(i * 2) % spec.colors.length][1] };
    }
    seatOf(peer) { return this.seats ? this.seats.findIndex((q) => q.kind === 'guest' && q.peer === peer) : -1; }
    open() { return !!(this.room && this.room.mq && this.room.mq.some((m) => m.ok)); }
    kind(q) { return q.kind === 'local' ? 'host' : q.kind; }
    guests() { return this.seats.filter((q) => q.kind === 'guest').length; }
    save() { G.store.set('net', { leg: this.leg, traffic: this.traffic, cpu: this.cpu, seats: this.seats.slice(1).map((q) => (q.kind === 'guest' ? q.was || 'cpu' : q.kind)) }); }
    list() { return this.seats.map((q) => ({ k: this.kind(q), n: q.n || 0, name: q.name, car: q.car, color: q.color, a: q.away ? 1 : 0 })); }

    // ---- host ----
    peerIn(id) {
      let i = this.seats.findIndex((q, k) => k > 0 && q.kind === 'cpu');
      if (i < 0) i = this.seats.findIndex((q, k) => k > 0 && q.kind === 'off');
      if (i < 0 || this.room.locked) { this.room.send(id, { t: i < 0 ? 'nofree' : 'busy' }); return; }
      const n = ++this.guestN;
      this.seats[i] = Object.assign({}, this.seats[i], { kind: 'guest', peer: id, n, was: this.seats[i].kind, name: L_('GJEST', 'GUEST') + ' ' + n });
      G.audio.sfx('select');
      this.sendLobby();
    }
    peerOut(id) {
      const i = this.seatOf(id);
      if (i < 0) return;
      this.seats[i] = this.cpuSeat(i, this.seats[i].was || 'cpu');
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
    lobbyFor(peer) { return { t: 'lobby', seats: this.list(), me: this.seatOf(peer), leg: this.leg, traffic: this.traffic, cpu: this.cpu, code: this.code }; }
    sendLobby() { if (this.host) for (const id of this.room.peerIds()) this.room.send(id, this.lobbyFor(id)); }
    toggle(i) { const q = this.seats[i]; if (!q || i === 0 || q.kind === 'guest') return; q.kind = q.kind === 'cpu' ? 'off' : 'cpu'; this.save(); this.sendLobby(); }
    setLeg(d) { const L = G.LEG_ORDER, k = L.indexOf(this.leg); this.leg = L[(k + d + L.length) % L.length]; this.save(); this.sendLobby(); }
    setTraffic() { this.traffic = !this.traffic; this.save(); this.sendLobby(); }
    setCpu() { this.cpu = 1 - this.cpu; this.save(); this.sendLobby(); }
    // a guest's name, car and colour (checked: a name is plain text, the car and colour must exist)
    setPlayer(i, m) {
      const q = this.seats[i];
      if (!q) return;
      const spec = G.CARS.find((c) => c.id === m.car) || G.CARS[0];
      const name = KAL.clean(String(m.name || '')).toLocaleUpperCase();
      Object.assign(q, { name: name || q.name, car: spec.id, color: spec.colors.some((c) => c[1] === m.color) ? m.color : spec.colors[0][1] });
      this.sendLobby();
    }
    // this device's car or colour changed in the lobby
    mine() {
      const c = myCar();
      if (this.host) { Object.assign(this.seats[0], c, { name: myName() }); this.sendLobby(); }
      else { if (this.me >= 0 && this.seats) Object.assign(this.seats[this.me], c); this.room.toHost(Object.assign({ t: 'me', name: myName() }, c)); }
    }
    startRace() {
      const slots = [0, 1, 2, 3];
      for (let k = 3; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [slots[k], slots[j]] = [slots[j], slots[k]]; }
      const m = { t: 'start', leg: this.leg, traffic: this.traffic, cpu: this.cpu, seed: (Math.random() * 1e9) >>> 0, seats: this.list(), slots, at: this.room.now() + START };
      this.room.locked = true;
      this.room.broadcast(m);
      G.setScene('netDrive', { net: m });
    }
    toLobby() {
      this.room.locked = false;
      this.room.broadcast({ t: 'tolobby' });
      this.sendLobby();
      G.setScene('netLobby', {});
    }

    // ---- both ----
    msg(id, m) {
      if (this.host) {
        if (m.t === 'me') { const i = this.seatOf(id); if (i > 0) this.setPlayer(i, m); return; }
        if (G.scene && G.scene.onNet) G.scene.onNet(id, m);
        return;
      }
      switch (m.t) {
        case 'lobby':
          this.seats = (m.seats || []).map((q) => ({ kind: q.k, n: q.n, name: q.name, car: q.car, color: q.color, away: !!q.a }));
          this.me = m.me; this.leg = m.leg; this.traffic = m.traffic; this.cpu = m.cpu; this.status = 'lobby';
          // once: who we are and what we drive
          if (!this.told && this.me >= 0) { this.told = true; this.mine(); }
          break;
        case 'nofree': this.failed('full'); break;
        case 'busy': this.failed('busy'); break;
        case 'start': {
          // (sent again when we come back: the race we are in already goes on)
          const sc = G.scene;
          if (G.sceneName === 'netDrive' && sc.m && sc.m.seed === m.seed && sc.m.at === m.at) break;
          G.setScene('netDrive', { net: m });
          break;
        }
        case 'tolobby': G.setScene('netLobby', {}); break;
        default: if (G.scene && G.scene.onNet) G.scene.onNet(id, m);
      }
    }
    hostAway() { this.awayNow = true; if (G.scene && G.scene.onNetAway) G.scene.onNetAway(-1); }
    hostBack() {
      this.awayNow = false;
      this.mine();                                       // (the host may have had to give the seat away and take us in again)
      if (G.scene && G.scene.onNetHostBack) G.scene.onNetHostBack();
    }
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
  G.scenes.netLobby = G.menuScene({
    enter() {
      this.msg = null; this.sig = ''; this.code = ''; this.focus = null;
      G.attract.ensure();
      const N = G.raceNet;
      this.view = !N ? 'menu' : N.host ? 'host' : N.status === 'lobby' ? 'guest' : 'connecting';
      if (N && N.host) { N.room.locked = false; N.mine(); }
      if (!G.Net.supported()) this.msg = L_('Denne nettleseren kan dessverre ikke spille på nett.', 'Sadly this browser cannot play online.');
      this.layout();
    },
    go(view, msg) { this.view = view; this.msg = msg || null; this.focus = null; this.layout(); },
    leave() {
      if (G.raceNet) G.raceNet.close();
      if (this.view === 'menu') G.setScene('title');
      else this.go('menu');
    },
    onBack() { G.audio.sfx('back'); this.leave(); },
    onResize() { this.layout(); },
    makeRoom() {
      if (!G.Net.supported()) return;
      G.raceNet = Session.host();
      G.audio.unlock();
      this.go('host');
    },
    joinRoom() {
      if (this.code.length !== 4) return;
      G.raceNet = Session.join(this.code);
      G.audio.unlock();
      this.go('connecting');
    },
    onNetFail(why) { this.go('code', (WHY[why] || WHY.noconnect)(this.code)); },
    onNetLost(why) { this.go('menu', (why === 'bye' ? WHY.bye : WHY.lost)()); },
    onNetLeave() { this.layout(); },
    // (host) a guest is back: it may still be in a race that ended while it was away
    onNetBack(i, id) { G.raceNet.room.send(id, { t: 'tolobby' }); },
    // this device's car (and colour) from the lobby: the garage's choice is changed too
    nextCar() {
      const S = G.settings;
      S.car = (S.car + 1) % G.CARS.length; G.saveSettings();
      if (G.raceNet) G.raceNet.mine();
      const spec = G.CARS[S.car];
      if (G.attract.d) { G.attract.d.spec = spec; G.render.setCar(spec.id, myCar().color); }
    },
    nextColor() {
      const S = G.settings, spec = G.CARS[S.car] || G.CARS[0];
      S.colors[spec.id] = ((S.colors[spec.id] || 0) + 1) % spec.colors.length; G.saveSettings();
      if (G.raceNet) G.raceNet.mine();
      G.render.setCar(spec.id, myCar().color);
    },
    update(dt) {
      G.attract.update(dt);
      const N = G.raceNet;
      if (this.view === 'connecting' && N && N.status === 'lobby') this.go('guest');
      if (N && N.seats && (this.view === 'host' || this.view === 'guest')) {
        const sig = N.seats.map((q) => q.kind).join() + N.me;
        if (sig !== this.sig) { this.sig = sig; this.layout(); }
      }
    },
    onPointerDown(ptr) { this.menuDown(ptr); },
    onPointerUp(ptr, c) { this.menuUp(ptr, c); },
    onKey(code, down) {
      if (!down) return;
      if (code === 'Escape' || code === 'GpB' || (code === 'Backspace' && this.view !== 'code')) { this.onBack(); return; }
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
      const back = (label) => ({ x: s.l + 12 * u, y: s.t + 12 * u, w: 118 * u, h: 44 * u, label, icon: 'back', sfx: 'back', fs: 13 * u, action: () => this.leave() });
      if (this.view === 'menu') {
        b.push(back(L_('TILBAKE', 'BACK')));
        const bw = Math.min(300 * u, W - 40 * u), bh = 54 * u, x = (W - bw) / 2;
        const y = Math.min(H - s.b - 2 * bh - 28 * u, Math.max(H * 0.56, s.t + 200 * u));
        b.push({ x, y, w: bw, h: bh, label: L_('LAG ROM', 'MAKE A ROOM'), icon: 'flag', primary: true, big: true, action: () => this.makeRoom() });
        b.push({ x, y: y + bh + 12 * u, w: bw, h: bh, label: L_('BLI MED', 'JOIN'), icon: 'net', big: true, action: () => this.go('code') });
      } else if (this.view === 'code') {
        b.push(back(L_('TILBAKE', 'BACK')));
        const Kp = this.keypad();
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].forEach((k, i) => {
          const o = { x: Kp.x + (i % 3) * (Kp.k + Kp.g), y: Kp.y + Math.floor(i / 3) * (Kp.k + Kp.g), w: Kp.k, h: Kp.k, label: k, fs: Kp.k * 0.38, sfx: 'blip' };
          if (k === '⌫') Object.assign(o, { sfx: 'back', action: () => { this.code = this.code.slice(0, -1); this.msg = null; } });
          else if (k === 'OK') Object.assign(o, { primary: true, label: () => (this.code.length === 4 ? 'OK' : '·'), action: () => this.joinRoom() });
          else o.action = () => this.digit(k);
          b.push(o);
        });
      } else if (this.view === 'connecting') {
        const bw = Math.min(260 * u, W - 40 * u);
        b.push({ x: (W - bw) / 2, y: H * 0.62, w: bw, h: 50 * u, label: L_('AVBRYT', 'CANCEL'), icon: 'back', sfx: 'back', action: () => this.leave() });
      } else if (N && N.seats) this.lobbyLayout(b, N, back);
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
    lobbyLayout(b, N, back) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, host = N.host;
      b.push(back(host ? L_('STENG', 'CLOSE') : L_('FORLAT', 'LEAVE')));
      const two = !G.portrait && W > 560 * u;
      const L = { two };
      if (two) {
        L.cw = Math.min(380 * u, (W - s.l - s.r - 50 * u) / 2);
        L.sx = W / 2 - L.cw - 10 * u; L.sy = s.t + 82 * u; L.rx = W / 2 + 10 * u;
        L.rh = G.clamp((H - s.b - 16 * u - L.sy) / 4 - 8 * u, 36 * u, 48 * u);
      } else {
        L.cw = Math.min(W - s.l - s.r - 30 * u, 420 * u);
        L.sx = W / 2 - L.cw / 2; L.sy = s.t + 104 * u; L.rx = L.sx;
        L.rh = G.clamp((H - s.b - L.sy - 290 * u) / 4 - 8 * u, 38 * u, 48 * u);
      }
      for (let i = 0; i < 4; i++) {
        const y = L.sy + i * (L.rh + 8 * u), q = N.seats[i], pw = Math.min(92 * u, L.cw * 0.28);
        if (host && i > 0 && q.kind !== 'guest') b.push({ x: L.sx + L.cw - pw - 5 * u, y: y + 5 * u, w: pw, h: L.rh - 10 * u, fs: 13 * u, label: () => (N.seats[i].kind === 'cpu' ? 'CPU' : L_('AV', 'OFF')), sfx: 'blip', action: () => N.toggle(i) });
      }
      // the leg (the host turns it), my car and colour, and for the host: traffic, the CPU drivers, and KJØR!
      const ch = 60 * u, a = 40 * u, rh = 42 * u, gap = 10 * u, half = (L.cw - gap) / 2;
      let y = two ? L.sy : L.sy + 4 * (L.rh + 8 * u) + 6 * u;
      L.cy = y; L.ch = ch;
      if (host) {
        b.push({ x: L.rx, y: y + ch / 2 - a / 2, w: a, h: a, label: '‹', fs: a * 0.6, round: true, sfx: 'blip', action: () => N.setLeg(-1) });
        b.push({ x: L.rx + L.cw - a, y: y + ch / 2 - a / 2, w: a, h: a, label: '›', fs: a * 0.6, round: true, sfx: 'blip', action: () => N.setLeg(1) });
      }
      y += ch + gap;
      b.push({ x: L.rx, y, w: half, h: rh, fs: 13 * u, icon: 'car', label: () => G.carById(myCar().car).name, sfx: 'blip', action: () => this.nextCar() });
      b.push({ x: L.rx + half + gap, y, w: half, h: rh, fs: 12 * u, label: '', swatch: () => colorName(G.carById(myCar().car), myCar().color), sfx: 'blip', action: () => this.nextColor() });
      y += rh + gap;
      if (host) {
        b.push({ x: L.rx, y, w: half, h: rh, fs: 12 * u, icon: 'road', label: () => (N.traffic ? L_('TRAFIKK: PÅ', 'TRAFFIC: ON') : L_('TRAFIKK: AV', 'TRAFFIC: OFF')), sfx: 'blip', action: () => N.setTraffic() });
        b.push({ x: L.rx + half + gap, y, w: half, h: rh, fs: 12 * u, label: () => 'CPU: ' + (N.cpu ? L_('RASK', 'FAST') : L_('ROLIG', 'EASY')), sfx: 'blip', action: () => N.setCpu() });
        y += rh + 12 * u;
        const bh = 54 * u;
        b.push({ x: L.rx, y: Math.min(y, H - s.b - bh - 10 * u), w: L.cw, h: bh, big: true, primary: true, icon: 'play', label: L_('KJØR!', 'DRIVE!'), action: () => { G.maybeFullscreen(); N.startRace(); } });
      }
      L.iy = y;
      this.L = L;
    },

    // ---------- drawing ----------
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, t = G.sceneTime, N = G.raceNet, ui = UI();
      G.attract.draw(ctx);
      ui.dim(ctx, 0.62);
      const title = (txt, y, col) => {
        const top = y < s.t + 70 * u, room = top ? W - s.l - s.r - 150 * u : W - 40 * u;
        const sz = ui.fitSize(ctx, txt, 26 * u, room - txt.length * 2, 900), tw = ui.measure(ctx, txt, sz, 900) + txt.length * 2;
        ui.text(ctx, txt, top ? Math.max(W / 2, s.l + 140 * u + tw / 2) : W / 2, y, { size: sz, weight: 900, align: 'center', spacing: 2, color: col || '#ffcf5a' });
      };
      const line = (txt, y, o) => ui.text(ctx, txt, (o && o.x) || W / 2, y, Object.assign({ size: ui.fitSize(ctx, txt, 14 * u, ((o && o.w) || W) - 40 * u, 700), weight: 700, align: 'center', color: '#c9d6f5' }, o || {}));
      if (this.view === 'menu') {
        title(L_('PÅ NETT', 'ONLINE'), s.t + 34 * u);
        const y = Math.max(s.t + 84 * u, this.buttons[1].y - 150 * u);
        const txt = [
          L_('Kjør om kapp på samme etappe – hver i sin bil.', 'Race each other on the same leg – each in your own car.'),
          L_('Hver på sin mobil eller sitt nettbrett – helst på samme wifi.', 'Each on your own phone or tablet – ideally on the same wifi.'),
          L_('Over internett går det også, når alle har egen IP-adresse.', 'It works over the internet too, when everyone has their own IP address.'),
          L_('Én lager rom – de andre blir med med koden.', 'One makes a room – the others join with the code.'),
        ];
        // one size for the four lines (the longest decides)
        const fs = Math.min(...txt.map((l) => ui.fitSize(ctx, l, 14 * u, W - s.l - s.r - 32 * u, 700)));
        if (this.msg) line(this.msg, y, { color: '#ffb0a0', weight: 800 });
        else line(txt[0], y, { size: fs });
        for (let k = 1; k < 4; k++) line(txt[k], y + k * 24 * u, { size: fs });
        line(L_('Lag rom og start alene for å kjøre mot CPU-sjåfører.', 'Make a room and start alone to race CPU drivers.'), y + 100 * u, { color: '#a8b4e0', size: Math.min(12.5 * u, fs) });
      } else if (this.view === 'code') {
        const Kp = this.keypad();
        title(L_('BLI MED', 'JOIN'), s.t + 34 * u);
        line(L_('Skriv romkoden fra verten', 'Type the room code from the host'), Kp.by - 64 * u, { x: Kp.bx, w: G.portrait ? W : Kp.x * 2 });
        const bw = 54 * u, bh = 66 * u, gap = 12 * u, x0 = Kp.bx - (4 * bw + 3 * gap) / 2;
        for (let i = 0; i < 4; i++) {
          const x = x0 + i * (bw + gap), on = i === this.code.length;
          ui.fillRR(ctx, x, Kp.by - bh / 2, bw, bh, 10 * u, 'rgba(8,14,44,0.8)', on && Math.sin(t * 6) > 0 ? '#ffcf5a' : 'rgba(170,200,255,0.4)', on ? 2 : 1);
          if (this.code[i]) ui.text(ctx, this.code[i], x + bw / 2, Kp.by + 2 * u, { size: 38 * u, weight: 900, align: 'center' });
        }
        if (this.msg) line(this.msg, Kp.by + bh / 2 + 30 * u, { x: Kp.bx, w: G.portrait ? W : Kp.x * 2, color: '#ffb0a0', weight: 800 });
      } else if (this.view === 'connecting') {
        title(L_('ROM ', 'ROOM ') + this.code, H * 0.36);
        line(L_('Kobler til verten ', 'Connecting to the host ') + '.'.repeat(1 + (Math.floor(t * 3) % 3)), H * 0.36 + 44 * u);
      } else if (N && N.seats && this.L) this.renderLobby(ctx, N, title);
      this.drawButtons(ctx);
      // the colour button: the colour as a dot, its name beside it (fitted, so a long English name stays clear of the dot)
      for (const b of this.buttons) if (b.swatch) {
        const y = b.y + b.h / 2 + (this.pressedBtn === b ? 2 : 0), name = b.swatch(), x0 = b.x + 32 * u, w = b.w - 40 * u;
        ctx.fillStyle = myCar().color; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(b.x + 18 * u, y, 8 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        const fs = UI().fitSize(ctx, name, b.fs, w - 0.8 * name.length, 800);
        UI().text(ctx, name, x0 + w / 2, y + 1, { size: fs, weight: 800, align: 'center', spacing: 0.8, color: '#ffffff' });
      }
    },
    renderLobby(ctx, N, title) {
      const u = G.u, W = G.W, s = G.safe, t = G.sceneTime, L = this.L, host = N.host, ui = UI();
      title(L_('ROM ', 'ROOM ') + N.code, s.t + 34 * u, '#ffe08a');
      const guests = N.guests();
      const info = host ? (!N.open() ? L_('Åpner rommet …', 'Opening the room …') : guests ? guests + L_(guests === 1 ? ' gjest er med' : ' gjester er med', guests === 1 ? ' guest has joined' : ' guests have joined') : L_('Venter på gjester … (eller kjør mot CPU)', 'Waiting for guests … (or race the CPU)'))
        : N.awayNow ? L_('Mistet nettet – kobler til igjen … ', 'Lost the network – reconnecting … ') + Math.ceil(N.room.awayLeft()) + ' s' : L_('Venter på at verten starter …', 'Waiting for the host to start …');
      const sub = host ? L_('De andre: PÅ NETT → BLI MED → ', 'The others: ONLINE → JOIN → ') + N.code : '';
      const a = host && guests ? 1 : 0.65 + 0.35 * Math.sin(t * 3);
      const iy = L.two ? s.t + 62 * u : s.t + 70 * u;
      ui.text(ctx, info, W / 2, iy, { size: ui.fitSize(ctx, info, 13.5 * u, W - 40 * u, 800), weight: 800, align: 'center', alpha: a });
      if (sub) {
        if (L.two) { const fb = this.buttons.find((q) => q.primary); if (fb) ui.text(ctx, sub, L.rx + L.cw / 2, Math.min(G.H - s.b - 8 * u, fb.y + fb.h + 16 * u), { size: ui.fitSize(ctx, sub, 11.5 * u, L.cw, 800), weight: 800, align: 'center', color: '#a8b4e0' }); }
        else ui.text(ctx, sub, W / 2, iy + 19 * u, { size: ui.fitSize(ctx, sub, 11.5 * u, W - 40 * u, 800), weight: 800, align: 'center', color: '#a8b4e0' });
      }
      // the four seats: name, car and colour, and who it is
      for (let i = 0; i < 4; i++) {
        const y = L.sy + i * (L.rh + 8 * u), q = N.seats[i], mine = i === N.me, k = N.host ? N.kind(q) : q.kind;
        const off = k === 'off', toggle = host && i > 0 && k !== 'guest';
        ui.fillRR(ctx, L.sx, y, L.cw, L.rh, 10 * u, mine ? 'rgba(255,207,90,0.14)' : 'rgba(6,10,34,0.62)', mine ? '#ffcf5a' : 'rgba(170,200,255,0.25)', mine ? 1.5 : 1);
        ctx.globalAlpha = off ? 0.4 : 1;
        ctx.fillStyle = TAGS[i]; ctx.beginPath(); ctx.arc(L.sx + 18 * u, y + L.rh / 2, 7 * u, 0, Math.PI * 2); ctx.fill();
        const nw = L.cw - 36 * u - (toggle ? Math.min(92 * u, L.cw * 0.28) + 10 * u : 70 * u);
        const nm = off ? L_('LEDIG', 'EMPTY') : q.name || '';
        ui.text(ctx, nm, L.sx + 32 * u, y + L.rh * 0.36, { size: ui.fitSize(ctx, nm, 15 * u, nw, 900), weight: 900, color: TAGS[i], spacing: 1 });
        if (!off) {
          const spec = G.carById(q.car), cn = spec.name + '  ·  ' + colorName(spec, q.color);
          ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(L.sx + 36 * u, y + L.rh * 0.72, 4.5 * u, 0, Math.PI * 2); ctx.fill();
          ui.text(ctx, cn, L.sx + 46 * u, y + L.rh * 0.73, { size: ui.fitSize(ctx, cn, 11 * u, nw - 14 * u, 700), weight: 700, color: '#c9d6f5' });
        }
        ctx.globalAlpha = 1;
        if (q.away && !mine) ui.text(ctx, L_('BORTE …', 'AWAY …'), L.sx + L.cw - 14 * u, y + L.rh / 2 + 1, { size: 12.5 * u, weight: 900, align: 'right', color: '#ffb0a0', alpha: 0.6 + 0.4 * Math.sin(t * 4) });
        else if (!toggle) ui.text(ctx, who(k, i, N.me), L.sx + L.cw - 14 * u, y + L.rh / 2 + 1, { size: 12.5 * u, weight: 900, align: 'right', color: mine ? '#ffe08a' : k === 'guest' || k === 'host' ? '#ffffff' : '#a8b4e0' });
      }
      // the leg
      const leg = G.LEGS[N.leg], a2 = host ? 48 * u : 8 * u;
      if (leg) {
        ui.panel(ctx, L.rx + a2, L.cy, L.cw - 2 * a2, L.ch, 12 * u, 0.6);
        ui.text(ctx, leg.name, L.rx + L.cw / 2, L.cy + L.ch * 0.36, { size: ui.fitSize(ctx, leg.name, 18 * u, L.cw - 2 * a2 - 16 * u, 900), weight: 900, align: 'center', spacing: 1.5 });
        const sub2 = leg.from + ' → ' + leg.to + '  ·  ' + leg.road + '  ·  ' + leg.km + ' km';
        ui.text(ctx, sub2, L.rx + L.cw / 2, L.cy + L.ch * 0.72, { size: ui.fitSize(ctx, sub2, 12 * u, L.cw - 2 * a2 - 16 * u, 700), weight: 700, align: 'center', color: '#c9d6f5' });
      }
      if (!host) {
        const tx = (N.traffic ? L_('Trafikk: på', 'Traffic: on') : L_('Trafikk: av', 'Traffic: off')) + '  ·  CPU: ' + (N.cpu ? L_('rask', 'fast') : L_('rolig', 'easy'));
        ui.text(ctx, tx, L.rx + L.cw / 2, L.iy + 16 * u, { size: 12.5 * u, weight: 700, align: 'center', color: '#a8b4e0' });
        ui.text(ctx, L_('Bilen og fargen din velger du her.', 'Pick your car and colour here.'), L.rx + L.cw / 2, L.iy + 38 * u, { size: 12 * u, weight: 600, align: 'center', color: '#8f9cc8' });
      }
    },
  });

  // ================= THE RACE =================
  // one sample of a car: [z, x, v, yaw, flags (1 braking, 2 spinning, 4 over the line), side of the fork, T]
  const r2 = (v) => Math.round(v * 100) / 100;
  const sample = (d, T) => {
    const p = d.p, fin = d.state === 'finish' || d.state === 'done';
    return [r2(p.z), r2(p.x), r2(p.v), Math.round(p.yaw * 1000) / 1000, (p.brake > 0.05 || fin ? 1 : 0) | (p.spinT > 0 ? 2 : 0) | (fin ? 4 : 0), d.side, Math.round(T)];
  };
  const D = G.scenes.drive;

  G.scenes.netDrive = G.menuScene({
    // borrowed from the drive alone: the controls, the radio, banners
    steerInput: D.steerInput, nextStation: D.nextStation, banner: D.banner, legId: D.legId,
    enter(p) {
      const N = G.raceNet, m = p.net;
      if (!N || !m || (!N.host && N.me < 0)) { G.setScene('netLobby', {}); return; }
      this.N = N; this.m = m; this.host = N.host; this.me = N.host ? 0 : N.me;
      const S = G.settings;
      this.seats = m.seats.map((q, i) => ({ i, kind: q.k, name: q.name || '?', car: q.car, color: q.color, n: q.n || 0, on: q.k !== 'off', fin: null, left: false, away: !!q.a, last: null, vis: null, finAt: 0 }));
      this.solo = this.host && !m.seats.some((q) => q.k === 'guest');
      const mine = this.seats[this.me];
      this.d = this.makeDrive(this.me, mine.car, S.gearbox);
      if (this.host) for (const q of this.seats) if (q.kind === 'cpu') { q.d = this.makeDrive(q.i, q.car, 'auto'); q.bot = new G.Bot(q.d, { skill: m.cpu ? 'good' : 'lazy', seed: (m.seed + q.i * 101) >>> 0 }); }
      const d = this.d;
      this.finZ = d.track.checkpoints[0];
      this.station = S.station;
      G.render.setCar(d.spec.id, mine.color);
      G.render.setLeg(this.legId());
      G.render.reset();
      G.render.setOthers(this.seats.filter((q) => q.on && q.i !== this.me).map((q) => [q.car, q.color]));
      G.audio.setCar(d.spec);
      G.audio.setStation(this.station, true);
      this.banners = []; this.buttons = []; this.bonusT = 0; this.goT = 0; this.pressed = null;
      this.hintA = G.progress.d.howto ? 1.2 : 4; this.lastCount = 9; this.forkWarn = false;
      this.manualTouch = d.gearbox === 'manual' && G.input.touchSeen;
      this.phase = 'count'; this.result = null; this.firstFin = 0; this.sendT = 0; this.menu = false; this.lost = null; this.overT = 0;
      this.places = []; this.myPlace = 0; this.clockStop = null; this.overList = null;
      G.hud.layout();
      G.wakeLock.acquire();
      G.input.calibrateTilt();
      const leg = d.track.legs[0].def;
      // (gone before 3-2-1, which is drawn where its second line is)
      this.banner(leg.name, leg.from + ' → ' + leg.to, { big: true, life: Math.max(1.2, (m.at - this.now()) / 1000 - 3.3), y: 0.2 });
    },
    exit() { G.audio.quietCar(); G.wakeLock.release(); G.render.setOthers([]); },
    now() { return this.N.room.now(); },
    // a car on the grid: two side by side, the second row ten metres back; on a road with one lane our way the left
    // one sits on the centre line (clear of the oncoming lorries)
    makeDrive(i, car, gearbox) {
      const m = this.m, d = new G.Drive({ mode: 'free', legs: [m.leg], car, gearbox, seed: m.seed, traffic: m.traffic !== false, state: 'count', count: 99 });
      const T = d.track, slot = m.slots ? m.slots[i] : i, row = slot >> 1, col = slot & 1;
      d.p.z = T.legStart[0] * G.SEG + (row ? 12 : 22);
      const si = T.seg(d.p.z), tot = T.lanes[si] + T.opp[si];
      d.p.x = T.lanes[si] >= 2 ? T.laneX(si, tot - 1 - col) : T.laneX(si, tot - 1) + (col ? -1.8 : 0.2);
      d.lastSeg = si;
      d.others = []; d.ghosts = [];
      return d;
    },
    drives() { const l = [this.d]; for (const q of this.seats) if (q.d) l.push(q.d); return l; },
    // where a seat's car is now, as this device knows it
    stateOf(q) {
      if (q.i === this.me) return this.d.p;
      if (q.d) return q.d.p;
      return q.vis;
    },

    // ---------- the race ----------
    update(dt) {
      const d = this.d;
      for (const b of this.banners) b.t += dt;
      this.banners = this.banners.filter((b) => b.t < b.life);
      if (this.solo && this.menu) { G.render.update(0, d); return; }
      const T = this.now(), m = this.m;
      this.bonusT = Math.max(0, this.bonusT - dt * 0.6);
      this.goT = Math.max(0, this.goT - dt);
      // the countdown follows the host's clock
      const cnt = (m.at - T) / 1000;
      for (const x of this.drives()) if (x.state === 'count') x.count = cnt > 0 ? cnt : 1e-6;
      if (d.state === 'count') { const c = Math.ceil(d.count - 0.2); if (c !== this.lastCount && c >= 1 && c <= 3) { this.lastCount = c; G.audio.sfx('beep'); } }
      if (this.phase === 'count' && d.state !== 'count') this.phase = 'race';
      // the controls (nothing while the menu is open; after the race the car stops)
      if (this.phase === 'over' || this.lost) { d.input.steer = 0; d.input.brake = 1; }
      else if (this.menu) { d.input.steer = 0; d.input.brake = 0; }
      else this.steerInput();
      if (d.state === 'run' && d.p.v > 15) this.hintA = Math.max(0, this.hintA - dt);
      // the others: where they are now, for the nudges and the picture
      this.othersNow(dt, T);
      d.step(dt);
      for (const e of d.events) this.event(e);
      d.events.length = 0;
      // the clock on the dashboard stops at the line (the drive itself starts the next leg's clock there)
      const meQ = this.seats[this.me];
      if (meQ.fin) d.legT = meQ.fin.time; else if (this.phase === 'over') d.legT = this.clockStop;
      this.stepCpus(dt);
      // the fork ahead (Oslo: both branches lead to the line)
      const Tr = d.track;
      if (Tr.forkS >= 0 && !d.chosen && d.p.z > Tr.forkS - 1000 && !this.forkWarn) { this.forkWarn = true; this.banner(L_('VELG VEI', 'PICK A ROAD'), '←  E6 · HAMAR · LILLEHAMMER     RV3 · ELVERUM · TYNSET  →', { life: 5, y: 0.2, color: '#ffcf5a', key: 'fork' }); }
      // sound
      const tunnel = !!(Tr.flags[Tr.seg(d.p.z)] & G.SF.TUNNEL);
      G.audio.drive({ rpm: d.p.rpm, load: d.p.load, v: d.p.v, surf: Tr.surf[Tr.seg(d.p.z)], slide: d.p.slide, spin: d.p.spinT > 0 ? 1 : 0, offroad: d.p.offroad, slip: d.p.slip, tunnel });
      G.render.update(dt, d);
      if (this.lost) return;
      // where we are: to the others
      this.sendT += dt;
      if (this.sendT >= SNAP && this.phase !== 'over') {
        this.sendT = Math.min(this.sendT - SNAP, SNAP);
        const mine = sample(d, T);
        if (this.host) {
          const list = [[0].concat(mine)];
          for (const q of this.seats) {
            if (q.d) list.push([q.i].concat(sample(q.d, T)));
            else if (q.kind === 'guest' && q.last && !q.left && !q.away) list.push([q.i].concat(q.last));
          }
          this.N.room.broadcast({ t: 'sn', p: list }, true);
        } else this.N.room.toHost({ t: 'st', s: mine }, true);
      }
      this.places = this.standing();
      if (this.host && this.phase === 'race') {
        const act = this.seats.filter((q) => q.on && !q.left);
        if (act.every((q) => q.fin) || (this.firstFin && T - this.firstFin > LAST * 1000)) this.endRace();
      }
      if (this.phase === 'over') this.overT += dt;
    },
    // the others' cars now: from their last message, carried forward by their speed and eased in (so a new message
    // never makes them jump); the CPU cars on the host are where their own simulation has them
    othersNow(dt, T) {
      const cut = !this.host && this.N.awayNow;          // no word from the host: the others are where we last saw them
      for (const q of this.seats) {
        if (q.i === this.me || q.d || !q.on) continue;
        const s = q.last;
        if (!s || q.left) { q.vis = null; continue; }
        if (q.away || cut) continue;
        const age = G.clamp((T - s[6]) / 1000, 0, 0.6), tz = s[0] + s[2] * age;
        let v = q.vis;
        if (!v || Math.abs(tz - v.z) > 40) v = q.vis = { z: tz, x: s[1], v: s[2], yaw: s[3] };
        else {
          v.z += v.v * dt;
          v.z += (tz - v.z) * Math.min(1, dt * 5);
          v.x += (s[1] - v.x) * Math.min(1, dt * 10);
          v.yaw += (s[3] - v.yaw) * Math.min(1, dt * 10);
          v.v = s[2];
        }
        v.brake = !!(s[4] & 1); v.spin = !!(s[4] & 2); v.side = s[5];
        if (s[4] & 4 && !q.finAt) q.finAt = T;
      }
      // every local simulation gets the others' cars (no nudges from a car that is over the line or gone, nor from one
      // we have not heard from for a second: it stands where it was last seen and would hold up whoever comes behind),
      // and ours gets the pictures
      const cars = [];
      for (const q of this.seats) {
        if (!q.on || q.left || ((q.away || cut) && q.i !== this.me)) continue;
        const p = this.stateOf(q);
        if (!p) continue;
        const d = q.i === this.me ? this.d : q.d;
        const done = d ? d.state === 'finish' || d.state === 'done' : !!q.finAt;
        const stale = !d && q.i !== this.me && (!q.last || T - q.last[6] > STALE);
        cars.push({ i: q.i, z: p.z, x: p.x, v: p.v, yaw: p.yaw, side: d ? d.side : p.side, brake: d ? p.brake > 0.05 || done : p.brake, gone: done || stale, hide: !d && q.finAt && T - q.finAt > 2500, key: q.car + '|' + q.color });
      }
      for (const x of [this.d].concat(this.seats.filter((q) => q.d).map((q) => q.d))) {
        const self = x === this.d ? this.me : this.seats.find((q) => q.d === x).i;
        x.others = cars.filter((c) => c.i !== self); x.seat = self;
      }
      this.d.ghosts = cars.filter((c) => c.i !== this.me && !c.hide).map((c) => ({ ghost: true, i: c.i, key: c.key, z: c.z, x: c.x, yaw: c.yaw, brake: c.brake, side: c.side }));
    },
    // the CPU drivers, frame by frame with our own car (on the host)
    stepCpus(dt) {
      for (const q of this.seats) {
        if (!q.bot) continue;
        if (this.phase === 'over') { q.d.input.steer = 0; q.d.input.brake = 1; } else q.bot.update(dt);
        q.d.step(dt);
        for (const e of q.d.events) if (e.type === 'finish') this.seatFin(q.i, e.time);
        q.d.events.length = 0;
      }
    },
    event(e) {
      const d = this.d;
      switch (e.type) {
        case 'finish': this.onFinish(e.time); break;
        case 'home': break;
        case 'checkpoint': break;
        case 'fork': {
          G.audio.sfx('fork');
          this.banners = this.banners.filter((b) => b.key !== 'fork');
          const r = G.ROUTES.find((q) => q.id === (e.side > 0 ? 'rv3' : 'e6'));
          if (r) this.banner(r.name, r.via, { big: true, life: 2.8, y: 0.24, color: '#ffcf5a' });
          break;
        }
        default: D.event.call(this, e);
      }
      void d;
    },
    // how far each one has come (over the line: by time)
    standing() {
      const list = [];
      for (const q of this.seats) {
        if (!q.on) continue;
        const p = this.stateOf(q);
        const pr = q.fin ? 1e9 - q.fin.time : p ? p.z : -1e9;
        list.push({ i: q.i, pr, left: q.left, z: p ? p.z : 0 });
      }
      list.sort((a, b) => (a.left - b.left) || (Math.abs(b.pr - a.pr) > 0.01 ? b.pr - a.pr : a.i - b.i));
      return list;
    },
    placeOf(i) { return 1 + this.places.findIndex((o) => o.i === i); },
    onFinish(time) {
      const q = this.seats[this.me];
      if (q.fin) return;
      q.fin = { time };
      if (this.host) this.seatFin(this.me, time, true);
      else this.N.room.toHost({ t: 'fin', time });
      const place = 1 + this.seats.filter((o) => o.fin && o.i !== this.me && o.fin.time < time).length;
      this.myPlace = place;
      G.audio.sfx(place === 1 ? 'record' : 'checkpoint'); G.vibrate([30, 40, 30, 40, 60]);
      this.banner(L_('I MÅL!', 'FINISHED!'), fmt(time) + '  ·  ' + ordinal(place), { big: true, life: 4, y: 0.24, color: place === 1 ? '#ffcf5a' : '#ffffff' });
    },
    // (host) one more is over the line
    seatFin(i, time, mine) {
      const q = this.seats[i];
      if (!q || (q.fin && !mine)) return;
      q.fin = { time };
      if (!this.firstFin) this.firstFin = this.now();
      if (i !== this.me) this.banner(q.name + L_(' er i mål!', ' is over the line!'), null, { life: 2, y: 0.32, color: TAGS[i], key: 'fin' + i });
      this.N.room.broadcast({ t: 'res', fin: this.seats.filter((o) => o.fin).map((o) => [o.i, o.fin.time]), first: this.firstFin });
    },
    endRace() {
      const list = this.seats.filter((q) => q.on).map((q) => { const p = this.stateOf(q); return [q.i, q.fin ? q.fin.time : null, q.left ? 1 : 0, Math.round(Math.max(0, this.finZ - (p ? p.z : 0)))]; });
      this.overList = list;
      this.N.room.broadcast({ t: 'over', list });
      this.showResult(list);
    },
    showResult(list) {
      if (this.phase === 'over') return;
      this.phase = 'over'; this.overT = 0; this.menu = false; this.clockStop = this.d.legT;
      const rows = list.map((r) => ({ i: r[0], time: r[1], left: !!r[2], togo: r[3] || 0 }));
      rows.sort((a, b) => (a.time == null) - (b.time == null) || (a.time != null ? a.time - b.time : (a.left - b.left) || a.togo - b.togo));
      const best = rows.length && rows[0].time != null ? rows[0].time : null;
      rows.forEach((r) => { r.place = r.time != null ? 1 + rows.filter((o) => o.time != null && o.time < r.time).length : 0; r.gap = best != null && r.time != null ? r.time - best : null; });
      this.result = rows;
      this.layoutOver();
    },
    // ---------- messages ----------
    onNet(id, m) {
      if (this.host) {
        const i = this.N.seatOf(id), q = this.seats[i];
        if (!q) return;
        if (m.t === 'st' && Array.isArray(m.s) && !q.left) this.push(q, m.s);
        else if (m.t === 'fin' && this.phase !== 'over') this.seatFin(i, +m.time || 0);
        return;
      }
      switch (m.t) {
        case 'sn': for (const s of m.p || []) { const q = this.seats[s[0]]; if (q && q.i !== this.me) this.push(q, s.slice(1)); } break;
        case 'res':
          for (const r of m.fin || []) { const q = this.seats[r[0]]; if (q && !q.fin) { q.fin = { time: r[1] }; if (q.i !== this.me) this.banner(q.name + L_(' er i mål!', ' is over the line!'), null, { life: 2, y: 0.32, color: TAGS[q.i], key: 'fin' + q.i }); } }
          if (m.first) this.firstFin = m.first;
          break;
        case 'gone': { const q = this.seats[m.s]; if (q && !q.left) { q.left = true; q.vis = null; if (!m.quiet) this.banner(q.name + L_(' forlot løpet', ' left the race'), null, { life: 2, y: 0.32, color: '#c9d6f5' }); } break; }
        case 'away': { const q = this.seats[m.s]; if (q && q.i !== this.me) { q.away = !!m.on; if (!m.on) { q.last = null; q.vis = null; } if (m.on && !m.quiet) this.banner(q.name + L_(' mistet nettet …', ' lost the network …'), null, { life: 2.2, y: 0.32, color: '#c9d6f5' }); } break; }
        case 'over': this.showResult(m.list || []); break;
        default: break;
      }
    },
    push(q, s) {
      if (!Array.isArray(s) || s.length < 7 || !isFinite(s[0]) || !isFinite(s[1])) return;
      if (q.last && s[6] <= q.last[6]) return;
      q.last = s;
    },
    onNetLeave(i) {
      const q = this.seats[i];
      if (!q) return;
      q.left = true; q.vis = null;
      this.banner(q.name + L_(' forlot løpet', ' left the race'), null, { life: 2, y: 0.32, color: '#c9d6f5' });
      this.N.room.broadcast({ t: 'gone', s: i });
    },
    onNetLost(why) { this.lost = why || 'lost'; this.menu = false; this.layoutLost(); },
    // a link is down. Host: a guest's (its car stops being drawn; the others are told). Guest: ours to the host (i < 0:
    // we drive on alone, and say so on the screen)
    onNetAway(i) {
      const q = this.seats[i];
      if (!q) return;
      q.away = true;
      this.banner(q.name + L_(' mistet nettet …', ' lost the network …'), null, { life: 2.2, y: 0.32, color: '#c9d6f5' });
      this.N.room.broadcast({ t: 'away', s: i, on: 1 });
    },
    // (host) it is back: tell it everything it may have missed; the start comes first (a guest already in this race
    // keeps going, one that missed a rematch joins it now)
    onNetBack(i, id) {
      const q = this.seats[i], R = this.N.room;
      if (!q) return;
      q.away = false; q.last = null; q.vis = null;          // (its next message puts it where it is now)
      R.broadcast({ t: 'away', s: i, on: 0 }, false, id);
      R.send(id, this.m);
      R.send(id, { t: 'res', fin: this.seats.filter((o) => o.fin).map((o) => [o.i, o.fin.time]), first: this.firstFin });
      for (const o of this.seats) {
        if (o.left) R.send(id, { t: 'gone', s: o.i, quiet: 1 });
        else if (o.away) R.send(id, { t: 'away', s: o.i, on: 1, quiet: 1 });
      }
      if (this.overList) R.send(id, { t: 'over', list: this.overList });
    },
    // (guest) the host is back: what it missed from us, and the others are put where its next message says
    onNetHostBack() {
      const q = this.seats[this.me];
      if (q && q.fin) this.N.room.toHost({ t: 'fin', time: q.fin.time });
      for (const o of this.seats) if (o.i !== this.me && !o.d) { o.last = null; o.vis = null; }
    },

    // ---------- drawing ----------
    render(ctx) {
      const d = this.d, u = G.u, W = G.W, H = G.H, sf = G.safe, ui = UI();
      G.render.frame(d, { dt: 1 / 60 });
      if (this.phase !== 'over' || this.overT < 1.2) {
        G.hud.draw(ctx, this);
        this.drawTags(ctx);
        this.drawPlaces(ctx);
        // ready: the countdown has not reached 3
        if (d.state === 'count' && d.count > 3.2) ui.text(ctx, L_('KLAR …', 'READY …'), W / 2, H * 0.42, { size: Math.min(46 * u, H * 0.11), weight: 900, align: 'center', spacing: 4, color: '#ffffff', sd: 4 });
        // over the line: the place, and how long the others have
        const me = this.seats[this.me];
        if (me.fin && this.phase !== 'over') {
          const left2 = this.firstFin ? Math.max(0, LAST - (this.now() - this.firstFin) / 1000) : 0;
          ui.text(ctx, ordinal(this.myPlace || this.placeOf(this.me)) + '  ·  ' + fmt(me.fin.time), W / 2, H * 0.62, { size: 20 * u, weight: 900, align: 'center', color: '#ffe08a', sd: 2 });
          ui.text(ctx, L_('Venter på de andre', 'Waiting for the others') + (left2 > 0 ? L_(' · løpet stenges om ', ' · the race closes in ') + Math.ceil(left2) + ' s' : ' …'), W / 2, H * 0.62 + 26 * u, { size: 13 * u, weight: 700, align: 'center', color: '#e8eeff', sd: 1.5 });
        } else if (this.firstFin && this.phase === 'race') {
          const left2 = Math.max(0, LAST - (this.now() - this.firstFin) / 1000);
          ui.text(ctx, L_('Løpet stenges om ', 'The race closes in ') + Math.ceil(left2) + ' s', W / 2, H * 0.16 + sf.t, { size: 15 * u, weight: 900, align: 'center', color: left2 < 10 && Math.sin(G.time * 8) > 0 ? '#ff8a7a' : '#ffe08a', sd: 2 });
        }
      }
      if (this.menu) this.drawMenu(ctx);
      if (this.phase === 'over' && this.overT > 1.2 && !this.lost) this.drawResult(ctx);
      if (this.lost) this.drawLost(ctx);
      else if (!this.host && this.N.awayNow) this.drawAway(ctx);
    },
    // (guest) no link to the host: we drive on, and try to come back
    drawAway(ctx) {
      const u = G.u, ui = UI(), W = G.W, left = Math.ceil(this.N.room.awayLeft());
      // (under the places list while driving: the road and the car are below it, the dashboard at the bottom)
      const y = this.phase === 'over' ? G.safe.t + 26 * u : Math.max(G.safe.t + 92 * u, (this.listBottom || 0) + 22 * u), txt = L_('Mistet nettet – kobler til igjen …', 'Lost the network – reconnecting …');
      const fs = ui.fitSize(ctx, txt, 15 * u, W - 60 * u, 900), w = Math.min(W - 24 * u, ui.measure(ctx, txt, fs, 900) + 60 * u);
      ui.fillRR(ctx, W / 2 - w / 2, y - 20 * u, w, 50 * u, 12 * u, 'rgba(40,10,10,0.78)', 'rgba(255,170,150,0.6)', 1.5);
      ui.text(ctx, txt, W / 2, y, { size: fs, weight: 900, align: 'center', color: '#ffd0c0', alpha: 0.7 + 0.3 * Math.sin(G.time * 5) });
      ui.text(ctx, L_('Kjør videre! ', 'Keep driving! ') + left + ' s', W / 2, y + 19 * u, { size: 12 * u, weight: 800, align: 'center', color: '#ffe8de' });
    },
    // the others' names over their cars (the places list at the top left says who is how far behind)
    drawTags(ctx) {
      const u = G.u, ui = UI(), kx = G.W / G.glCanvas.width, ky = G.H / G.glCanvas.height;
      for (const [i, g] of G.render.ghostScr) {
        const q = this.seats[i];
        if (!q || g.z > 160) continue;
        const a = G.clamp(1.5 - g.z / 110, 0.35, 1);
        ui.text(ctx, q.name, g.x * kx, g.y * ky - 9 * u, { size: G.clamp(g.w * kx * 0.16, 10 * u, 14 * u), weight: 900, align: 'center', color: TAGS[i], alpha: a, sd: 2 });
      }
    },
    // the places as they stand: under the leg's name (lower when the touch gear paddles are there)
    drawPlaces(ctx) {
      if (this.places.length < 2) return;
      const u = G.u, ui = UI(), sf = G.safe, top = sf.t + 10 * u;
      const x = sf.l + 14 * u;
      let y = top + (this.manualTouch ? 140 : 64) * u;
      const me = this.stateOf(this.seats[this.me]);
      for (const o of this.places) {
        const q = this.seats[o.i], mine = o.i === this.me, k = this.placeOf(o.i);
        ctx.globalAlpha = q.left ? 0.45 : 1;
        ui.text(ctx, k + '.', x, y, { size: 13 * u, weight: 900, color: mine ? '#ffe08a' : '#ffffff', sd: 1.5 });
        ctx.fillStyle = TAGS[o.i]; ctx.beginPath(); ctx.arc(x + 24 * u, y - 1, 5 * u, 0, Math.PI * 2); ctx.fill();
        const nm = mine ? L_('DEG', 'YOU') : q.name;
        ui.text(ctx, nm, x + 34 * u, y, { size: ui.fitSize(ctx, nm, 12.5 * u, 92 * u, 800), weight: 800, color: mine ? '#ffe08a' : TAGS[o.i], sd: 1.5 });
        let st = '';
        if (q.left) st = L_('UTE', 'OUT');
        else if (q.away && !mine) st = L_('BORTE …', 'AWAY …');
        else if (q.fin) st = fmt(q.fin.time);
        else if (!mine && me) { const dz = Math.round(o.z - me.z); st = (dz >= 0 ? '▲ ' : '▼ ') + Math.abs(dz) + ' m'; }
        if (st) ui.text(ctx, st, x + 196 * u, y, { size: 12 * u, weight: 800, align: 'right', color: q.away && !mine && !q.left ? '#ffb0a0' : '#e8eeff', sd: 1.5 });
        ctx.globalAlpha = 1;
        y += 18 * u;
      }
      this.listBottom = y;
    },
    // ---------- the menu while racing (the race goes on unless it is you against the CPU) ----------
    openMenu() {
      if (this.phase === 'over' || this.lost || this.menu) return;
      this.menu = true; G.input.releaseAll();
      if (this.solo) G.audio.quietCar();
      const u = G.u, bw = Math.min(300 * u, G.W - 40 * u), room = G.H - G.safe.t - G.safe.b;
      const n = this.host ? 4 : 3, gap = Math.min(12 * u, room * 0.02), bh = Math.max(34, Math.min(50 * u, (room * 0.7 - (n - 1) * gap) / n));
      const x = G.W / 2 - bw / 2;
      let y = G.safe.t + Math.max(70 * u, (room - n * bh - (n - 1) * gap) / 2 + 30 * u);
      const mk = (label, icon, action, primary, sfx) => { const b = { x, y, w: bw, h: bh, label, icon, action, primary, sfx }; y += bh + gap; return b; };
      this.buttons = [
        mk(L_('FORTSETT', 'CONTINUE'), 'play', () => this.closeMenu(), true),
        mk(() => 'RADIO: ' + G.STATIONS[this.station].name, 'radio', () => this.nextStation()),
      ].concat(this.host ? [
        mk(this.solo ? L_('TILBAKE TIL ROMMET', 'BACK TO THE ROOM') : L_('AVBRYT LØPET FOR ALLE', 'STOP THE RACE FOR ALL'), 'list', () => this.N.toLobby()),
        mk(L_('STENG ROMMET', 'CLOSE THE ROOM'), 'back', () => { this.N.close(); G.setScene('netLobby', {}); }, false, 'back'),
      ] : [
        mk(L_('FORLAT LØPET', 'LEAVE THE RACE'), 'back', () => { this.N.close(); G.setScene('netLobby', {}); }, false, 'back'),
      ]);
      this.focus = 0;
    },
    closeMenu() { this.menu = false; this.buttons = []; G.input.releaseAll(); G.audio.unlock(); },
    drawMenu(ctx) {
      const u = G.u, ui = UI();
      ui.dim(ctx, 0.55);
      ui.text(ctx, this.solo ? 'PAUSE' : L_('MENY', 'MENU'), G.W / 2, this.buttons[0].y - (this.solo ? 30 : 46) * u, { size: 30 * u, weight: 900, align: 'center', spacing: 3, color: '#ffcf5a' });
      if (!this.solo) ui.text(ctx, L_('Løpet går videre mens du er her!', 'The race goes on while you are here!'), G.W / 2, this.buttons[0].y - 18 * u, { size: 13 * u, weight: 700, align: 'center', color: '#ffb0a0' });
      this.drawButtons(ctx);
    },
    // ---------- the result ----------
    layoutOver() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, bh = Math.max(36, Math.min(50 * u, H * 0.12)), y = H - sf.b - bh - Math.min(16 * u, H * 0.03);
      if (this.host) {
        const bw = Math.min(200 * u, (W - 60 * u) / 3), x0 = W / 2 - (bw * 3 + 24 * u) / 2;
        this.buttons = [
          { x: x0, y, w: bw, h: bh, label: L_('STENG', 'CLOSE'), icon: 'back', sfx: 'back', action: () => { this.N.close(); G.setScene('netLobby', {}); } },
          { x: x0 + bw + 12 * u, y, w: bw, h: bh, label: L_('NY ETAPPE', 'NEW LEG'), icon: 'list', action: () => this.N.toLobby() },
          { x: x0 + 2 * (bw + 12 * u), y, w: bw, h: bh, label: L_('OMKAMP', 'REMATCH'), icon: 'restart', primary: true, action: () => this.N.startRace() },
        ];
        this.focus = 2;
      } else {
        const bw = Math.min(240 * u, W - 40 * u);
        this.buttons = [{ x: W / 2 - bw / 2, y, w: bw, h: bh, label: L_('FORLAT', 'LEAVE'), icon: 'back', sfx: 'back', action: () => { this.N.close(); G.setScene('netLobby', {}); } }];
        this.focus = 0;
      }
    },
    drawResult(ctx) {
      const u = G.u, W = G.W, sf = G.safe, ui = UI(), a = G.clamp((this.overT - 1.2) * 3, 0, 1), rows = this.result || [];
      ctx.globalAlpha = a;
      ui.dim(ctx, 0.5);
      const bottom = this.buttons[0].y - (this.host ? 10 : 30) * u;
      const lh = Math.min(34 * u, (bottom - sf.t - 96 * u) / Math.max(1, rows.length));
      const pw = Math.min(W - 24 * u, 480 * u), px = W / 2 - pw / 2, ph = 76 * u + lh * rows.length, top = Math.max(sf.t + 8 * u, (sf.t + bottom) / 2 - ph / 2);
      ui.panel(ctx, px, top, pw, ph, 18 * u, 0.82);
      const leg = this.d.track.legs[0].def;
      ui.text(ctx, leg.name, W / 2, top + 22 * u, { size: ui.fitSize(ctx, leg.name, 12.5 * u, pw - 30 * u, 800), weight: 800, align: 'center', color: '#ffcf5a', spacing: 2 });
      const me = rows.find((r) => r.i === this.me), head = me && me.place === 1 ? L_('DU VANT!', 'YOU WON!') : me && me.place ? ordinal(me.place) : L_('RESULTAT', 'RESULT');
      ui.text(ctx, head, W / 2, top + 50 * u, { size: 26 * u, weight: 900, align: 'center', spacing: 2, color: me && me.place === 1 ? '#ffe08a' : '#ffffff' });
      let y = top + 76 * u + lh * 0.4;
      const fs = Math.min(15 * u, lh * 0.5);
      for (const r of rows) {
        const q = this.seats[r.i], mine = r.i === this.me;
        if (!q) continue;
        if (mine) ui.fillRR(ctx, px + 8 * u, y - lh * 0.45, pw - 16 * u, lh * 0.9, 8 * u, 'rgba(255,207,90,0.12)');
        ui.text(ctx, r.place ? r.place + '.' : '–', px + 18 * u, y, { size: fs, weight: 900, color: r.place === 1 ? '#ffcf5a' : '#ffffff' });
        ctx.fillStyle = TAGS[r.i]; ctx.beginPath(); ctx.arc(px + 48 * u, y - 1, 6 * u, 0, Math.PI * 2); ctx.fill();
        const nm = q.name + '  ·  ' + G.carById(q.car).name;
        ui.text(ctx, nm, px + 60 * u, y, { size: ui.fitSize(ctx, nm, fs, pw * 0.46, 800), weight: 800, color: mine ? '#ffe08a' : TAGS[r.i] });
        const t = r.time != null ? fmt(r.time) + (r.gap ? '  +' + r.gap.toFixed(2) : '') : r.left ? L_('FORLOT', 'LEFT') : L_('IKKE I MÅL', 'NOT OVER THE LINE') + ' (' + r.togo + ' m)';
        ui.text(ctx, t, px + pw - 16 * u, y, { size: ui.fitSize(ctx, t, fs, pw * 0.38, 800), weight: 800, align: 'right', color: r.time != null ? '#ffffff' : '#8f9cc8' });
        y += lh;
      }
      if (!this.host) ui.text(ctx, L_('Venter på verten …', 'Waiting for the host …'), W / 2, this.buttons[0].y - 14 * u, { size: 13 * u, weight: 700, align: 'center', color: '#c9d6f5', alpha: 0.65 + 0.35 * Math.sin(G.time * 3) });
      ctx.globalAlpha = 1;
      this.drawButtons(ctx);
    },
    // ---------- the host is gone ----------
    layoutLost() {
      const u = G.u, bw = Math.min(260 * u, G.W - 40 * u);
      this.buttons = [{ x: G.W / 2 - bw / 2, y: G.H * 0.58, w: bw, h: 52 * u, label: L_('TIL MENYEN', 'TO THE MENU'), icon: 'back', primary: true, action: () => G.setScene('netLobby', {}) }];
      this.focus = 0;
    },
    drawLost(ctx) {
      const u = G.u, ui = UI(), b = this.buttons[0], bye = this.lost === 'bye';
      const head = bye ? L_('VERTEN STENGTE ROMMET', 'THE HOST CLOSED THE ROOM') : L_('MISTET KONTAKTEN MED VERTEN', 'LOST THE CONNECTION TO THE HOST');
      const sub = bye ? L_('Takk for løpet!', 'Thanks for the race!') : L_('Løpet er avbrutt.', 'The race is stopped.');
      ui.dim(ctx, 0.55);
      const pw = Math.min(420 * u, G.W - 24 * u), top = b.y - 96 * u, ph = b.h + 114 * u;
      ui.panel(ctx, G.W / 2 - pw / 2, top, pw, ph, 18 * u, 0.88);
      ui.text(ctx, head, G.W / 2, top + 34 * u, { size: ui.fitSize(ctx, head, 22 * u, pw - 36 * u, 900), weight: 900, align: 'center', color: '#ffb0a0' });
      ui.text(ctx, sub, G.W / 2, top + 64 * u, { size: 14 * u, weight: 700, align: 'center', color: '#c9d6f5' });
      this.drawButtons(ctx);
    },
    // ---------- input ----------
    onPointerDown(ptr) {
      if (this.menu || this.phase === 'over' || this.lost) { this.menuDown(ptr); ptr.ui = true; return; }
      const h = G.hud.hit(ptr.x, ptr.y, this.manualTouch);
      if (h) {
        ptr.ui = true; ptr.hud = h; this.pressed = h;
        if (h === 'up') this.d.input.up = true;
        if (h === 'down') this.d.input.down = true;
      }
    },
    onPointerUp(ptr, cancel) {
      if (ptr.hud) {
        this.pressed = null;
        if (cancel) return;
        if (ptr.hud === 'pause' && G.hud.hit(ptr.x, ptr.y) === 'pause') { G.audio.sfx('select'); this.openMenu(); }
        if (ptr.hud === 'radio' && G.hud.hit(ptr.x, ptr.y) === 'radio') this.nextStation();
        return;
      }
      if (this.menu || this.phase === 'over' || this.lost) this.menuUp(ptr, cancel);
    },
    onKey(code, down) {
      if (this.menu || this.phase === 'over' || this.lost) {
        if (down && this.menu && (code === 'Escape' || code === 'KeyP' || code === 'GpStart' || code === 'GpB')) { this.closeMenu(); return; }
        this.menuKey(code, down);
        return;
      }
      if (!down) return;
      if (code === 'Escape' || code === 'KeyP' || code === 'GpStart') { this.openMenu(); return; }
      if (code === 'KeyR' || code === 'Tab' || code === 'GpY') { this.nextStation(); return; }
      if (code === 'KeyE' || code === 'KeyX' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'GpRB' || code === 'GpX') this.d.input.up = true;
      if (code === 'KeyQ' || code === 'KeyZ' || code === 'ControlLeft' || code === 'ControlRight' || code === 'GpLB') this.d.input.down = true;
    },
    onBack() { if (this.lost) G.setScene('netLobby', {}); else if (this.menu) this.closeMenu(); else if (this.phase !== 'over') this.openMenu(); },
    onHide() { if (this.solo && this.phase !== 'over') this.openMenu(); },
    onResize() { G.hud.layout(); if (this.phase === 'over') this.layoutOver(); else if (this.lost) this.layoutLost(); else if (this.menu) { this.menu = false; this.openMenu(); } },
  });
})();
