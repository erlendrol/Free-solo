'use strict';
/* KAPPFLYGING on several devices (or against the CPU): the session, the lobby and the race.
   One device makes a room and shows a four-digit code; the others (up to three) type it in. The host chooses the
   course and who flies the empty seats (a CPU pilot, or nobody) and starts the race. Every device flies its own
   sleigh with its own simulation (no waiting for the others: the controls feel exactly as alone), and tells the host
   where it is 20 times a second; the host sends everyone's place to everyone (its own sleigh and the CPU pilots, which
   it flies, included). The others are drawn a little behind real time, between two of their messages, in their colours;
   sleighs do not touch each other. Each one counts its own time and says when it is through the last gate. The race
   ends when everyone is home, or 45 seconds after the first one.
   A device that loses its link (a phone moving from wifi to the mobile network) keeps its seat for a while (net.js):
   it flies on alone, the others do not see its sleigh, and when it is back the host sends what it missed (the start,
   who is home, who has left, the result) and the guest says again what the host missed (its finish). */
(function () {
  const G = window.G, S = G.SIM, K = G.KAPP, UI = G.ui;
  const APP = 'luke6-kapp';
  const SNAP = 0.05;      // s between position messages
  const BEHIND = 140;     // ms: the others are drawn at least this far in the past (further when their messages come
                          // later, as over the internet: see push)
  const LAST = 45;        // s after the first one home, the race closes
  const START = 4000;     // ms from FLY! to the start
  const WHY = KAL.en ? {
    notfound: (c) => 'Room ' + c + ' not found. Check the code, and that the host has it open.',
    full: () => 'The room is full.',
    busy: () => 'They are in the middle of a race. Try again when it is over.',
    old: () => 'The host has another version of the game. Reload the page on both.',
    noconnect: () => 'Found the room but could not connect. Try on the same wifi.',
    lost: () => 'Lost contact with the host.',
    bye: () => 'The host closed the room.',
  } : {
    notfound: (c) => 'Fant ikke rom ' + c + '. Sjekk koden, og at verten har rommet åpent.',
    full: () => 'Rommet er fullt.',
    busy: () => 'De er midt i et løp. Prøv igjen når det er ferdig.',
    old: () => 'Verten har en annen utgave av spillet. Last siden på nytt på begge.',
    noconnect: () => 'Fant rommet, men fikk ikke kontakt. Prøv på samme wifi.',
    lost: () => 'Mistet kontakten med verten.',
    bye: () => 'Verten stengte rommet.',
  };
  const P = (i) => G.PLAYERS[i];
  // who a seat is, seen from this device
  const who = (kind, i, me, n) => (i === me ? KAL.t('DEG', 'YOU') : kind === 'host' || kind === 'local' ? KAL.t('VERTEN', 'HOST') : kind === 'guest' ? KAL.t('GJEST', 'GUEST') + (n ? ' ' + n : '') : kind === 'cpu' ? 'CPU' : KAL.t('AV', 'OFF'));

  // ================= THE SESSION =================
  class Session {
    constructor(host) { this.host = host; this.seats = null; this.me = host ? 0 : -1; this.status = host ? 'open' : 'connecting'; this.err = null; this.code = ''; this.guestN = 0; }
    static host() {
      const N = new Session(true), st = G.store.get('kapp', {});
      N.course = K.byId(st.course).id; N.skill = G.clamp(st.skill == null ? 1 : st.skill | 0, 0, 2);
      const cpu = Array.isArray(st.cpu) ? st.cpu : ['cpu', 'cpu', 'off'];
      N.seats = [{ kind: 'local' }].concat([0, 1, 2].map((k) => ({ kind: cpu[k] === 'off' ? 'off' : 'cpu' })));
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
    seatOf(peer) { return this.seats ? this.seats.findIndex((q) => q.kind === 'guest' && q.peer === peer) : -1; }
    open() { return !!(this.room && this.room.mq && this.room.mq.some((m) => m.ok)); }
    kinds() { return this.seats.map((q) => (q.kind === 'local' ? 'host' : q.kind)); }
    guests() { return this.seats.filter((q) => q.kind === 'guest').length; }
    save() { G.store.set('kapp', { course: this.course, skill: this.skill, cpu: this.seats.slice(1).map((q) => (q.kind === 'guest' ? q.was || 'cpu' : q.kind)) }); }

    // ---- host ----
    peerIn(id) {
      let i = this.seats.findIndex((q, k) => k > 0 && q.kind === 'cpu');
      if (i < 0) i = this.seats.findIndex((q, k) => k > 0 && q.kind === 'off');
      if (i < 0 || this.room.locked) { this.room.send(id, { t: i < 0 ? 'nofree' : 'busy' }); return; }
      this.seats[i] = { kind: 'guest', peer: id, n: ++this.guestN, was: this.seats[i].kind };
      G.audio.sfx('select');
      this.sendLobby();
    }
    peerOut(id) {
      const i = this.seatOf(id);
      if (i < 0) return;
      this.seats[i] = { kind: this.seats[i].was || 'cpu' };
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
    aways() { return this.seats.map((q) => (q.away ? 1 : 0)); }
    lobbyFor(peer) { return { t: 'lobby', kinds: this.kinds(), ns: this.seats.map((q) => q.n || 0), aw: this.aways(), me: this.seatOf(peer), course: this.course, skill: this.skill, code: this.code }; }
    sendLobby() { if (this.host) for (const id of this.room.peerIds()) this.room.send(id, this.lobbyFor(id)); }
    toggle(i) { const q = this.seats[i]; if (!q || i === 0 || q.kind === 'guest') return; q.kind = q.kind === 'cpu' ? 'off' : 'cpu'; this.save(); this.sendLobby(); }
    setCourse(d) { const L = K.COURSES, k = K.index(this.course); this.course = L[(k + d + L.length) % L.length].id; this.save(); this.sendLobby(); }
    setSkill() { this.skill = (this.skill + 1) % 3; this.save(); this.sendLobby(); }
    startRace() {
      const m = { t: 'start', course: this.course, skill: this.skill, kinds: this.kinds(), ns: this.seats.map((q) => q.n || 0), aw: this.aways(), at: this.room.now() + START };
      this.room.locked = true;
      this.room.broadcast(m);
      G.setScene('kapp', { net: m });
    }
    toLobby() {
      this.room.locked = false;
      this.room.broadcast({ t: 'tolobby' });
      this.sendLobby();
      G.setScene('kappNet', {});
    }

    // ---- both ----
    msg(id, m) {
      if (this.host) { if (G.scene && G.scene.onNet) G.scene.onNet(id, m); return; }
      switch (m.t) {
        case 'lobby':
          this.seats = m.kinds.map((k, i) => ({ kind: k, n: m.ns[i], away: !!(m.aw && m.aw[i]) }));
          this.me = m.me; this.course = m.course; this.skill = m.skill; this.status = 'lobby';
          break;
        case 'nofree': this.failed('full'); break;
        case 'busy': this.failed('busy'); break;
        case 'start': {
          // (sent again when we come back: the race we are in already goes on)
          const sc = G.scene;
          if (G.sceneName === 'kapp' && sc.m && sc.m.at === m.at && sc.m.course === m.course) break;
          G.setScene('kapp', { net: m });
          break;
        }
        case 'tolobby': G.setScene('kappNet', {}); break;
        default: if (G.scene && G.scene.onNet) G.scene.onNet(id, m);
      }
    }
    hostAway() { this.awayNow = true; if (G.scene && G.scene.onNetAway) G.scene.onNetAway(-1); }
    hostBack() { this.awayNow = false; if (G.scene && G.scene.onNetHostBack) G.scene.onNetHostBack(); }
    lostHost(why) {
      this.status = 'lost'; this.err = why; this.awayNow = false;
      if (G.kappNet === this) G.kappNet = null;
      if (G.scene && G.scene.onNetLost) G.scene.onNetLost(why);
    }
    failed(why) {
      this.status = 'failed'; this.err = why;
      this.room.close();
      if (G.kappNet === this) G.kappNet = null;
      if (G.scene && G.scene.onNetFail) G.scene.onNetFail(why);
    }
    close() { this.room.close(); if (G.kappNet === this) G.kappNet = null; }
  }
  G.KappSession = Session;
  G.kappNet = null;

  // ================= THE LOBBY =================
  // views: menu (make a room or join one), code (type the code), connecting, host, guest
  G.scenes.kappNet = G.menuScene(Object.assign({}, G.menuCommon, {
    enter() {
      this.msg = null; this.sig = ''; this.code = ''; this.focus = null;
      G.audio.music(true, 1);
      const N = G.kappNet;
      this.view = !N ? 'menu' : N.host ? 'host' : N.status === 'lobby' ? 'guest' : 'connecting';
      if (N && N.host) { N.room.locked = false; N.sendLobby(); }
      if (!G.Net.supported()) this.msg = KAL.t('Denne nettleseren kan dessverre ikke spille på nett.', 'Sorry, this browser cannot play online.');
      this.layout();
    },
    go(view, msg) { this.view = view; this.msg = msg || null; this.focus = null; this.layout(); },
    leave() {
      if (G.kappNet) G.kappNet.close();
      if (this.view === 'menu') G.setScene('title', {});
      else this.go('menu');
    },
    onBack() { G.audio.sfx('back'); this.leave(); },
    makeRoom() {
      if (!G.Net.supported()) return;
      G.kappNet = Session.host();
      this.go('host');
    },
    joinRoom() {
      if (this.code.length !== 4) return;
      G.kappNet = Session.join(this.code);
      this.go('connecting');
    },
    onNetFail(why) { this.go('code', (WHY[why] || WHY.noconnect)(this.code)); },
    onNetLost(why) { this.go('menu', (why === 'bye' ? WHY.bye : WHY.lost)()); },
    onNetLeave() { this.layout(); },
    // (host) a guest is back: it may still be in a race that ended while it was away
    onNetBack(i, id) { G.kappNet.room.send(id, { t: 'tolobby' }); },
    update(dt) {
      G.menuCommon.update.call(this, dt);
      const N = G.kappNet;
      if (this.view === 'connecting' && N && N.status === 'lobby') this.go('guest');
      if (N && N.seats && (this.view === 'host' || this.view === 'guest')) {
        const sig = N.seats.map((q) => q.kind).join() + N.me + N.course;
        if (sig !== this.sig) { this.sig = sig; this.layout(); }
      }
    },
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
      const u = G.u, W = G.W, H = G.H, s = G.safe, N = G.kappNet;
      const b = [];
      if (this.view === 'menu') {
        b.push(G.backBtn(this));
        const bw = Math.min(300 * u, W - 40 * u), bh = 56 * u, x = (W - bw) / 2;
        const y = Math.min(H - s.b - 2 * bh - 30 * u, Math.max(H * 0.56, s.t + 200 * u));
        b.push({ x, y, w: bw, h: bh, label: KAL.t('LAG ROM', 'MAKE A ROOM'), icon: 'flag', primary: true, big: true, action: () => this.makeRoom() });
        b.push({ x, y: y + bh + 12 * u, w: bw, h: bh, label: KAL.t('BLI MED', 'JOIN'), icon: 'net', big: true, action: () => this.go('code') });
      } else if (this.view === 'code') {
        b.push(G.backBtn(this));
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
        b.push({ x: (W - bw) / 2, y: H * 0.62, w: bw, h: 50 * u, label: KAL.t('AVBRYT', 'CANCEL'), icon: 'back', sfx: 'back', action: () => this.leave() });
      } else if (N && N.seats) this.lobbyLayout(b, N);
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
    lobbyLayout(b, N) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, host = N.host;
      b.push({ x: s.l + 12 * u, y: s.t + 12 * u, w: 118 * u, h: 42 * u, label: host ? KAL.t('STENG', 'CLOSE') : KAL.t('FORLAT', 'LEAVE'), icon: 'back', sfx: 'back', fs: 13 * u, action: () => this.leave() });
      const two = !G.portrait && W > 560 * u;
      const L = { two };
      if (two) {
        L.cw = Math.min(380 * u, (W - s.l - s.r - 50 * u) / 2);
        L.sx = W / 2 - L.cw - 10 * u; L.sy = s.t + 82 * u; L.rx = W / 2 + 10 * u;
        L.rh = G.clamp((H - s.b - 16 * u - L.sy) / 4 - 8 * u, 34 * u, 46 * u);
      } else {
        L.cw = Math.min(W - s.l - s.r - 30 * u, 420 * u);
        L.sx = W / 2 - L.cw / 2; L.sy = s.t + 104 * u; L.rx = L.sx; L.rh = 44 * u;
      }
      for (let i = 0; i < 4; i++) {
        const y = L.sy + i * (L.rh + 8 * u), q = N.seats[i], pw = Math.min(124 * u, L.cw * 0.38);
        if (host && i > 0 && q.kind !== 'guest') b.push({ x: L.sx + L.cw - pw - 5 * u, y: y + 4 * u, w: pw, h: L.rh - 8 * u, fs: 13 * u, label: () => (N.seats[i].kind === 'cpu' ? 'CPU' : KAL.t('AV', 'OFF')), sfx: 'blip', action: () => N.toggle(i) });
      }
      // the course (and for the host: the CPU's skill, and FLY!)
      const ch = 60 * u, a = 40 * u;
      let y = two ? L.sy : L.sy + 4 * (L.rh + 8 * u) + 10 * u;
      L.cy = y; L.ch = ch;
      if (host) {
        b.push({ x: L.rx, y: y + ch / 2 - a / 2, w: a, h: a, label: '‹', fs: a * 0.6, round: true, sfx: 'blip', action: () => N.setCourse(-1) });
        b.push({ x: L.rx + L.cw - a, y: y + ch / 2 - a / 2, w: a, h: a, label: '›', fs: a * 0.6, round: true, sfx: 'blip', action: () => N.setCourse(1) });
        y += ch + 10 * u;
        b.push({ x: L.rx, y, w: L.cw, h: 42 * u, fs: 13 * u, icon: 'sled', label: () => KAL.t('CPU-PILOTER: ', 'CPU PILOTS: ') + K.SKILL[N.skill].name, sfx: 'blip', action: () => N.setSkill() });
        y += 42 * u + 12 * u;
        const bh = 54 * u;
        b.push({ x: L.rx, y: Math.min(y, H - s.b - bh - 10 * u), w: L.cw, h: bh, big: true, primary: true, icon: 'play', label: 'FLY!', action: () => N.startRace() });
      }
      this.L = L;
    },

    // ---------- drawing ----------
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, t = G.sceneTime, N = G.kappNet;
      UI.dim(ctx, 0.6);
      const title = (txt, y, col) => {
        const top = y < s.t + 70 * u, room = top ? W - s.l - s.r - 150 * u : W - 40 * u;
        const sz = UI.fitSize(ctx, txt, 26 * u, room - txt.length * 2, 900), tw = UI.measure(ctx, txt, sz, 900) + txt.length * 2;
        UI.text(ctx, txt, top ? Math.max(W / 2, s.l + 140 * u + tw / 2) : W / 2, y, { size: sz, weight: 900, align: 'center', spacing: 2, color: col || '#ffe6a8' });
      };
      const line = (txt, y, o) => UI.text(ctx, txt, (o && o.x) || W / 2, y, Object.assign({ size: UI.fitSize(ctx, txt, 14 * u, ((o && o.w) || W) - 40 * u, 700), weight: 700, align: 'center', color: '#c8d4ff' }, o || {}));
      if (this.view === 'menu') {
        title(KAL.t('KAPPFLYGING', 'AIR RACE'), s.t + 34 * u);
        const y = this.buttons[1].y - 150 * u;
        // (a message from the last room takes the place of the first line)
        if (this.msg) line(this.msg, y, { color: '#ffb0a0', weight: 800 });
        else line(KAL.t('Fly om kapp gjennom portene over byen – i riktig rekkefølge.', 'Race through the gates over the town – in the right order.'), y);
        line(KAL.t('Hver på sin mobil eller sitt nettbrett – helst på samme wifi.', 'Each on your own phone or tablet – ideally on the same wifi.'), y + 24 * u);
        line(KAL.t('Over internett går det også, når alle har egen IP-adresse.', 'It works over the internet too, when everyone has their own IP address.'), y + 48 * u);
        line(KAL.t('Én lager rom – de andre blir med med koden.', 'One makes a room – the others join with the code.'), y + 72 * u);
        const lc = KAL.t('Lag rom og start alene for å fly mot CPU-piloter.', 'Make a room and start alone to race CPU pilots.');
        line(lc, y + 100 * u, { color: '#a8b4e0', size: UI.fitSize(ctx, lc, 12.5 * u, W - 40 * u, 700) });
      } else if (this.view === 'code') {
        const Kp = this.keypad();
        title(KAL.t('BLI MED', 'JOIN'), s.t + 34 * u);
        line(KAL.t('Skriv romkoden fra verten', 'Type the room code from the host'), Kp.by - 64 * u, { x: Kp.bx, w: G.portrait ? W : Kp.x * 2 });
        const bw = 54 * u, bh = 66 * u, gap = 12 * u, x0 = Kp.bx - (4 * bw + 3 * gap) / 2;
        for (let i = 0; i < 4; i++) {
          const x = x0 + i * (bw + gap), on = i === this.code.length;
          UI.fillRR(ctx, x, Kp.by - bh / 2, bw, bh, 10 * u, 'rgba(8,14,44,0.8)', on && Math.sin(t * 6) > 0 ? '#ffd36a' : 'rgba(170,200,255,0.4)', on ? 2 : 1);
          if (this.code[i]) UI.text(ctx, this.code[i], x + bw / 2, Kp.by + 2 * u, { size: 38 * u, weight: 900, align: 'center' });
        }
        if (this.msg) line(this.msg, Kp.by + bh / 2 + 30 * u, { x: Kp.bx, w: G.portrait ? W : Kp.x * 2, color: '#ffb0a0', weight: 800 });
      } else if (this.view === 'connecting') {
        title(KAL.t('ROM ', 'ROOM ') + this.code, H * 0.36);
        line(KAL.t('Kobler til verten ', 'Connecting to the host ') + '.'.repeat(1 + (Math.floor(t * 3) % 3)), H * 0.36 + 44 * u);
      } else if (N && N.seats && this.L) this.renderLobby(ctx, N, title);
      this.drawButtons(ctx);
    },
    renderLobby(ctx, N, title) {
      const u = G.u, W = G.W, s = G.safe, t = G.sceneTime, L = this.L, host = N.host;
      title(KAL.t('ROM ', 'ROOM ') + N.code, s.t + 34 * u, '#ffe08a');
      const guests = N.guests();
      const info = host ? (!N.open() ? KAL.t('Åpner rommet …', 'Opening the room …') : guests ? guests + (guests === 1 ? KAL.t(' gjest er med', ' guest has joined') : KAL.t(' gjester er med', ' guests have joined')) : KAL.t('Venter på gjester … (eller fly mot CPU)', 'Waiting for guests … (or race the CPU)'))
        : N.awayNow ? KAL.t('Mistet nettet – kobler til igjen … ', 'Lost the network – reconnecting … ') + Math.ceil(N.room.awayLeft()) + ' s' : KAL.t('Venter på at verten starter …', 'Waiting for the host to start …');
      const sub = host ? KAL.t('De andre: KAPPFLYGING → BLI MED → ', 'The others: AIR RACE → JOIN → ') + N.code : N.me >= 0 ? KAL.t('Du flyr ' + P(N.me).name + ' slede', 'You fly the ' + P(N.me).name + ' sleigh') : '';
      const a = host && guests ? 1 : 0.65 + 0.35 * Math.sin(t * 3);
      const iy = L.two ? s.t + 64 * u : s.t + 70 * u;
      UI.text(ctx, info, W / 2, iy, { size: UI.fitSize(ctx, info, 13.5 * u, W - 40 * u, 800), weight: 800, align: 'center', alpha: a });
      if (L.two && host) { const fb = this.buttons.find((q) => q.primary); if (fb) UI.text(ctx, sub, L.rx + L.cw / 2, fb.y + fb.h + 18 * u, { size: UI.fitSize(ctx, sub, 11.5 * u, L.cw, 800), weight: 800, align: 'center', color: '#a8b4e0' }); }
      if (!L.two || !host) UI.text(ctx, sub, W / 2, iy + 19 * u, { size: UI.fitSize(ctx, sub, host ? 11.5 * u : 15 * u, W - 40 * u, 800), weight: 800, align: 'center', color: !host && N.me >= 0 ? P(N.me).css : '#a8b4e0' });
      // the four seats
      for (let i = 0; i < 4; i++) {
        const y = L.sy + i * (L.rh + 8 * u), q = N.seats[i], mine = i === N.me, k = q.kind;
        const off = k === 'off';
        UI.fillRR(ctx, L.sx, y, L.cw, L.rh, 10 * u, mine ? 'rgba(255,211,74,0.14)' : 'rgba(6,10,34,0.6)', mine ? '#ffd34a' : 'rgba(170,200,255,0.25)', mine ? 1.5 : 1);
        ctx.globalAlpha = off ? 0.45 : 1;
        ctx.fillStyle = P(i).css; ctx.beginPath(); ctx.arc(L.sx + 20 * u, y + L.rh / 2, 8 * u, 0, Math.PI * 2); ctx.fill();
        UI.text(ctx, P(i).name, L.sx + 36 * u, y + L.rh / 2 + 1, { size: 15 * u, weight: 900, color: P(i).css, spacing: 1 });
        ctx.globalAlpha = 1;
        if (q.away && !mine) UI.text(ctx, KAL.t('BORTE …', 'AWAY …'), L.sx + L.cw - 16 * u, y + L.rh / 2 + 1, { size: 13 * u, weight: 900, align: 'right', color: '#ffb0a0', alpha: 0.6 + 0.4 * Math.sin(t * 4) });
        else if (!(host && i > 0 && k !== 'guest')) {
          const lab = who(k, i, N.me, q.n);
          UI.text(ctx, lab, L.sx + L.cw - 16 * u, y + L.rh / 2 + 1, { size: 13 * u, weight: 900, align: 'right', color: mine ? '#ffe08a' : k === 'guest' || k === 'host' ? '#ffffff' : '#a8b4e0' });
        }
      }
      // the course
      const c = K.byId(N.course), a2 = host ? 48 * u : 8 * u;
      UI.panel(ctx, L.rx + a2, L.cy, L.cw - 2 * a2, L.ch, 12 * u, 0.55);
      UI.text(ctx, c.name, L.rx + L.cw / 2, L.cy + L.ch * 0.38, { size: 19 * u, weight: 900, align: 'center', spacing: 1.5 });
      UI.text(ctx, c.place + '  ·  ' + c.gates.length + KAL.t(' porter', ' gates'), L.rx + L.cw / 2, L.cy + L.ch * 0.74, { size: 12 * u, weight: 700, align: 'center', color: '#b8c6ff' });
      if (!host) UI.text(ctx, KAL.t('CPU-piloter: ', 'CPU pilots: ') + K.SKILL[N.skill].name, L.rx + L.cw / 2, L.cy + L.ch + 22 * u, { size: 12.5 * u, weight: 700, align: 'center', color: '#a8b4e0' });
    },
  }));

  // ================= THE RACE =================
  // one sample of a sleigh: [x, y, a, vx, vy, tl, tr, next gate, flags (1 dead, 2 waiting at a gate, 4 home), T]
  const r2 = (v) => Math.round(v * 100) / 100;
  const sample = (R, T) => { const F = R.F; return [r2(F.x), r2(F.y), r2(F.a), r2(F.vx), r2(F.vy), r2(F.tl), r2(F.tr), R.next, (F.dead ? 1 : 0) | (R.hold ? 2 : 0) | (R.done ? 4 : 0), Math.round(T)]; };

  class KappRun extends G.Run {
    constructor(sc, o) { super(null, o); this.sc = sc; this.crashSub = KAL.t('Tilbake til siste port', 'Back to the last gate'); }
    onEvent(e) {
      const A = G.audio, n = this.W.gates.length;
      switch (e.type) {
        case 'gate':
          this.fx.star(e.x, e.y);
          if (!e.fin) { A.sfx('deliver', { chimney: true }); G.vibrate(15); this.msg(KAL.t('PORT ', 'GATE ') + (e.i + 1) + ' / ' + n, { life: 1.1, key: 'gate', col: '#ffe6a8' }); }
          return;
        case 'finish': this.sc.onFinish(e); return;
        case 'unhold': A.sfx('blip'); return;
        case 'respawn':
          super.onEvent(e);
          if (this.M.hold) this.msg(KAL.t('Gi gass når du er klar', 'Fire the engines when you are ready'), { life: 3, key: 'hold', col: '#ffe6a8' });
          return;
        default: super.onEvent(e);
      }
    }
    visuals(dt) {
      super.visuals(dt);
      // sparkles drift off the lamps on the tips of the next gate
      const g = this.W.gates[this.M.next];
      if (g && Math.random() < dt * 30 * G.q().parts) {
        const t = Math.random() < 0.5 ? g.a : g.b, a = Math.random() * Math.PI * 2;
        this.fx.add(t[0] + Math.cos(a) * 0.3, t[1] + Math.sin(a) * 0.3, 0.3, Math.cos(a) * 0.6, Math.sin(a) * 0.6 + 0.3, 0, { kind: 1, size: 0.3 + Math.random() * 0.3, bright: 2.4, life: 0.6 + Math.random() * 0.5, c: g.fin ? [1, 0.45, 0.35] : [1, 0.8, 0.35], drag: 1.5 });
      }
      this.sc.othersVisuals(dt);
    }
  }

  G.scenes.kapp = G.menuScene({
    enter(p) {
      const N = G.kappNet, m = p.net;
      if (!N || !m || (!N.host && N.me < 0)) { G.setScene('kappNet', {}); return; }
      this.N = N; this.m = m; this.host = N.host; this.me = N.host ? 0 : N.me;
      const W = (this.W = K.build(m.course));
      this.R = new K.GateRun(W, { slot: this.me, assist: G.settings.assist });
      this.run = new KappRun(this, { W, M: this.R, col: this.me, ghost: null });
      this.run.decorate = (o) => this.decorate(o);
      this.run.onStep = () => this.stepCpus();
      this.solo = this.host && !m.kinds.some((k) => k === 'guest');
      this.seats = m.kinds.map((kind, i) => ({ i, kind, n: (m.ns && m.ns[i]) || 0, on: kind !== 'off', buf: [], fin: null, left: false, away: !!(m.aw && m.aw[i]), next: 0, flags: 0, vis: null, last: null }));
      if (this.host) for (const q of this.seats) if (q.kind === 'cpu') { q.R = new K.GateRun(W, { slot: q.i }); q.bot = new K.GateBot(q.R, K.SKILL[m.skill] || K.SKILL[1]); }
      this.lag = 0; this.behind = Math.max(BEHIND, N.behind || 0);
      this.phase = 'count'; this.result = null; this.firstFin = 0; this.sendT = 0; this.menu = false; this.lost = null; this.overT = 0; this.overList = null;
      this.inL = this.inR = this.keysL = this.keysR = false; this.ptrSide = new Map(); this.showHalves = 4;
      this.buttons = []; this.lastCount = 9; this.places = []; this.goT = 0; this.clockStop = null; this.myPlace = 0;
      G.audio.music(false);
      G.wakeLock.acquire();
      this.run.msg(W.name, { big: true, sub: W.place + '  ·  ' + W.gates.length + KAL.t(' porter', ' gates'), life: 2.4, col: '#ffe6a8' });
    },
    exit() { G.audio.quiet(); G.wakeLock.release(); },
    now() { return this.N.room.now(); },
    name(i) { const q = this.seats[i]; return P(i).name + ' (' + who(q.kind, i, this.me, q.n) + ')'; },

    // ---------- the controls (as in 'play') ----------
    engines() {
      let L = this.keysL, R = this.keysR;
      for (const s of this.ptrSide.values()) { if (s === 'L') L = true; if (s === 'R') R = true; }
      const pad = G.input.pad;
      if (pad.active) { if (pad.brake > 0.3) L = true; if (pad.gas > 0.3) R = true; }
      if (G.settings.mirror) { const t = L; L = R; R = t; }
      return [L, R];
    },

    // ---------- the race ----------
    update(dt) {
      if (this.solo && this.menu) return;
      const T = this.now(), m = this.m;
      if (this.phase === 'count') {
        const k = Math.ceil((m.at - T) / 1000);
        if (k < this.lastCount && k >= 1 && k <= 3) { this.lastCount = k; G.audio.sfx('blip'); }
        if (T >= m.at) {
          this.phase = 'race'; this.goT = T;
          this.R.go(); for (const q of this.seats) if (q.R) q.R.go();
          G.audio.sfx('pad'); G.vibrate(30);
        }
      }
      const fly = this.phase !== 'over' && !this.menu && !this.lost;
      const [L, R] = fly ? this.engines() : [false, false];
      this.inL = G.settings.mirror ? R : L; this.inR = G.settings.mirror ? L : R;
      this.run.update(dt, L, R);
      if (this.R.started) this.showHalves = Math.max(0, this.showHalves - dt);
      G.audio.update(this.run.audioState(), dt);
      if (this.lost) return;
      // where everyone is: to the others
      this.sendT += dt;
      if (this.sendT >= SNAP) {
        this.sendT = Math.min(this.sendT - SNAP, SNAP);
        const mine = sample(this.R, T);
        if (this.host) {
          const list = [[0].concat(mine)];
          for (const q of this.seats) {
            if (q.R) list.push([q.i].concat(sample(q.R, T)));
            else if (q.kind === 'guest' && q.last && !q.left && !q.away) list.push([q.i].concat(q.last));
          }
          this.N.room.broadcast({ t: 'sn', p: list }, true);
        } else this.N.room.toHost({ t: 'st', s: mine }, true);
      }
      // the places as they stand
      this.places = this.standing();
      // the end
      if (this.host && this.phase === 'race') {
        const act = this.seats.filter((q) => q.on && !q.left);
        if (act.every((q) => q.fin) || (this.firstFin && T - this.firstFin > LAST * 1000)) this.endRace();
      }
      if (this.phase === 'over') this.overT += dt;
    },
    // the CPU pilots, step by step with the local sleigh (on the host)
    stepCpus() {
      for (const q of this.seats) {
        if (!q.bot) continue;
        const a = this.phase === 'over' ? [false, false] : q.bot.act();
        q.R.step(a[0], a[1]);
        for (const e of q.R.events) if (e.type === 'finish') this.seatFin(q.i, e.time, q.R.crashes);
      }
    },
    // how far each one has come (finished: by time)
    standing() {
      const W = this.W, list = [];
      for (const q of this.seats) {
        if (!q.on) continue;
        let pr;
        if (q.i === this.me) pr = this.R.progress();
        else if (q.fin) pr = 1e6 - q.fin.time;
        else if (q.R) pr = q.R.progress();
        else { const g = W.gates[q.next], v = q.vis; pr = q.next * 1000 - (g && v ? Math.hypot(g.x - v.x, g.y - v.y) : 500); }
        if (q.i === this.me && q.fin) pr = 1e6 - q.fin.time;
        list.push({ i: q.i, pr, left: q.left });
      }
      list.sort((a, b) => (a.left - b.left) || (Math.abs(b.pr - a.pr) > 0.01 ? b.pr - a.pr : a.i - b.i));
      return list;
    },
    placeOf(i) { return 1 + this.places.findIndex((o) => o.i === i); },
    onFinish(e) {
      const time = e.time, q = this.seats[this.me];
      q.fin = { time, crashes: this.R.crashes };
      if (this.host) this.seatFin(this.me, time, this.R.crashes, true);
      else this.N.room.toHost({ t: 'fin', time, crashes: this.R.crashes });
      const place = 1 + this.seats.filter((o) => o.fin && o.i !== this.me && o.fin.time < time).length;
      this.myPlace = place;
      G.audio.sfx('fanfare', { level: place === 1 ? 2 : place === 2 ? 1 : 0 }); G.vibrate([30, 40, 30, 40, 60]);
      this.run.msg(KAL.t('I MÅL!', 'FINISHED!'), { big: true, col: place === 1 ? '#ffd36a' : '#ffffff', sub: G.fmtT(time) + '  ·  ' + G.ord(place) + KAL.t(' plass', ' place'), life: 4 });
      this.run.fx.firework(e.x || this.R.F.x, this.R.F.y + 6, P(this.me).col);
    },
    // (host) one more is home
    seatFin(i, time, crashes, mine) {
      const q = this.seats[i];
      if (!q || q.fin && !mine) return;
      q.fin = { time, crashes };
      if (!this.firstFin) this.firstFin = this.now();
      if (i !== this.me) this.run.msg(P(i).name + KAL.t(' er i mål!', ' has finished!'), { life: 2, col: P(i).css, key: 'fin' + i });
      this.N.room.broadcast({ t: 'res', fin: this.seats.filter((o) => o.fin).map((o) => [o.i, o.fin.time, o.fin.crashes]), first: this.firstFin });
    },
    endRace() {
      const list = this.seats.filter((q) => q.on).map((q) => [q.i, q.fin ? q.fin.time : null, q.fin ? q.fin.crashes : 0, q.left ? 1 : 0, q.i === this.me ? this.R.next : q.R ? q.R.next : q.next]);
      this.overList = list;
      this.N.room.broadcast({ t: 'over', list });
      this.showResult(list);
    },
    showResult(list) {
      if (this.phase === 'over') return;
      this.phase = 'over'; this.overT = 0; this.menu = false; this.clockStop = this.R.time;
      // everyone stops where they are
      this.R.hold = !this.R.F.dead; for (const q of this.seats) if (q.R) q.R.hold = !q.R.F.dead;
      const rows = list.map((r) => ({ i: r[0], time: r[1], crashes: r[2], left: !!r[3], gates: r[4] || 0 }));
      rows.sort((a, b) => (a.time == null) - (b.time == null) || (a.time != null ? a.time - b.time : (a.left - b.left) || b.gates - a.gates));
      rows.forEach((r, k) => { r.place = r.time != null ? 1 + rows.filter((o) => o.time != null && o.time < r.time).length : 0; void k; });
      this.result = rows;
      this.layoutOver();
    },
    // ---------- messages ----------
    onNet(id, m) {
      if (this.host) {
        const i = this.N.seatOf(id), q = this.seats[i];
        if (!q) return;
        if (m.t === 'st' && Array.isArray(m.s) && !q.left) { q.last = m.s; this.push(q, m.s); }
        else if (m.t === 'fin' && this.phase !== 'over') this.seatFin(i, +m.time || 0, m.crashes | 0);
        return;
      }
      switch (m.t) {
        case 'sn': for (const s of m.p || []) { const q = this.seats[s[0]]; if (q && q.i !== this.me) this.push(q, s.slice(1)); } break;
        case 'res':
          for (const r of m.fin || []) { const q = this.seats[r[0]]; if (q && !q.fin) { q.fin = { time: r[1], crashes: r[2] }; if (q.i !== this.me) this.run.msg(P(q.i).name + KAL.t(' er i mål!', ' has finished!'), { life: 2, col: P(q.i).css, key: 'fin' + q.i }); } }
          if (m.first) this.firstFin = m.first;
          break;
        case 'gone': { const q = this.seats[m.s]; if (q && !q.left) { q.left = true; q.vis = null; if (!m.quiet) this.run.msg(P(q.i).name + KAL.t(' forlot løpet', ' left the race'), { life: 2, col: '#c8d4ff' }); } break; }
        case 'away': {
          const q = this.seats[m.s];
          if (!q || q.i === this.me) break;
          q.away = !!m.on; q.buf = [];
          if (m.on && !m.quiet) this.run.msg(P(q.i).name + KAL.t(' mistet nettet …', ' lost the network …'), { life: 2.2, col: '#c8d4ff' });
          break;
        }
        case 'over': this.showResult(m.list || []); break;
        default: break;
      }
    },
    push(q, s) {
      if (s.length < 10) return;
      const b = q.buf;
      if (b.length && s[9] <= b[b.length - 1][9]) return;
      b.push(s); if (b.length > 40) b.shift();
      q.next = s[7]; q.flags = s[8];
      // how late the messages come (host clock): quick to follow a late one, slow to forget it
      const late = this.now() - s[9];
      this.lag += (late - this.lag) * (late > this.lag ? 0.25 : 0.005);
    },
    onNetLeave(i) {
      const q = this.seats[i];
      if (!q) return;
      q.left = true; q.vis = null;
      this.run.msg(P(i).name + KAL.t(' forlot løpet', ' left the race'), { life: 2, col: '#c8d4ff' });
      this.N.room.broadcast({ t: 'gone', s: i });
    },
    onNetLost(why) { this.lost = why || 'lost'; this.menu = false; this.layoutLost(); },
    // a link is down. Host: a guest's (its sleigh stops being drawn; the others are told). Guest: ours to the host
    // (i < 0: we fly on alone, and say so on the screen)
    onNetAway(i) {
      const q = this.seats[i];
      if (!q) return;
      q.away = true;
      this.run.msg(P(i).name + KAL.t(' mistet nettet …', ' lost the network …'), { life: 2.2, col: '#c8d4ff' });
      this.N.room.broadcast({ t: 'away', s: i, on: 1 });
    },
    // (host) it is back: tell it everything it may have missed; the start comes first (a guest already in this race
    // flies on, one that missed a rematch joins it now)
    onNetBack(i, id) {
      const q = this.seats[i], R = this.N.room;
      if (!q) return;
      q.away = false; q.buf = []; q.last = null;            // (its next message puts it where it is now)
      R.broadcast({ t: 'away', s: i, on: 0 }, false, id);
      R.send(id, this.m);
      R.send(id, { t: 'res', fin: this.seats.filter((o) => o.fin).map((o) => [o.i, o.fin.time, o.fin.crashes]), first: this.firstFin });
      for (const o of this.seats) {
        if (o.left) R.send(id, { t: 'gone', s: o.i, quiet: 1 });
        else if (o.away) R.send(id, { t: 'away', s: o.i, on: 1, quiet: 1 });
      }
      if (this.overList) R.send(id, { t: 'over', list: this.overList });
    },
    // (guest) the host is back: what it missed from us, and the others' paths start afresh
    onNetHostBack() {
      for (const q of this.seats) if (q.i !== this.me) q.buf = [];
      const q = this.seats[this.me];
      if (q && q.fin) this.N.room.toHost({ t: 'fin', time: q.fin.time, crashes: q.fin.crashes });
    },

    // ---------- the others on the screen ----------
    // a sleigh's state at host time T (between two of its messages; a little beyond the last one by its speed)
    interp(q, T) {
      const b = q.buf;
      if (!b.length) return null;
      if (T <= b[0][9]) return b[0];
      let k = b.length - 1;
      while (k > 0 && b[k][9] > T) k--;
      const a = b[k], c = b[k + 1];
      if (!c) {
        const d = Math.min((T - a[9]) / 1000, 0.25);
        if (a[8] & 3) return a;
        return [a[0] + a[3] * d, a[1] + a[4] * d, a[2], a[3], a[4], a[5], a[6], a[7], a[8], T];
      }
      const f = (T - a[9]) / Math.max(1, c[9] - a[9]), n = f < 0.5 ? a : c;
      // (a respawn is a jump: no sliding between the wreck and the gate)
      if ((a[8] & 1) !== (c[8] & 1)) return n;
      return [G.lerp(a[0], c[0], f), G.lerp(a[1], c[1], f), a[2] + S.wrap(c[2] - a[2]) * f, G.lerp(a[3], c[3], f), G.lerp(a[4], c[4], f), G.lerp(a[5], c[5], f), G.lerp(a[6], c[6], f), n[7], n[8], T];
    },
    othersVisuals(dt) {
      if (!this.seats) return;
      // drawn far enough behind that the next message is usually there already (on a home network: BEHIND)
      const want = G.clamp(this.lag + 70, BEHIND, 450);
      this.behind += (want - this.behind) * Math.min(1, dt * (want > this.behind ? 2 : 0.3));
      this.N.behind = this.behind;
      const T = this.now() - this.behind, fx = this.run.fx, Q = G.q(), cam = this.run.cam;
      const cut = !this.host && this.N.awayNow;          // no word from the host: the others are not shown
      for (const q of this.seats) {
        if (q.i === this.me || !q.on) continue;
        if ((q.away || cut) && !q.R) { if (q.vis) q.vis.show = false; continue; }
        const s = q.left ? null : q.R ? sample(q.R, 0) : this.interp(q, T);
        if (!s) { q.vis = null; continue; }
        const v = q.vis || (q.vis = { yaw: s[3] < 0 ? Math.PI : 0, face: s[3] < 0 ? -1 : 1, dead: !!(s[8] & 1) });
        const dead = !!(s[8] & 1), near = Math.abs(s[0] - cam.x) < cam.H * 1.2;
        if (dead && !v.dead) { fx.crash(s[0], s[1], s[3], s[4]); if (near) G.audio.sfx('crash', { pan: G.clamp((s[0] - cam.x) / 20, -1, 1) }); }
        if (!dead && v.dead) fx.deliver(s[0], s[1], [0.7, 0.85, 1]);
        v.dead = dead; v.show = !dead;
        v.x = s[0]; v.y = s[1]; v.a = s[2]; v.tl = s[5]; v.tr = s[6];
        if (s[3] > 1.4) v.face = 1; else if (s[3] < -1.4) v.face = -1;
        v.yaw += ((v.face > 0 ? 0 : Math.PI) - v.yaw) * Math.min(1, dt * 5);
        // their flames
        if (!dead && near) {
          const sn = Math.sin(v.a), c = Math.cos(v.a);
          for (const [px, k] of [[-1.05, v.tl], [1.05, v.tr]]) {
            if (k < 0.05 || Math.random() > Q.parts) continue;
            fx.flame(v.x + px * c + 0.86 * sn, v.y + px * sn - 0.86 * c, sn, -c, k, [s[3], s[4]]);
          }
        }
      }
    },
    sledLights(v) {
      const s = Math.sin(v.a), c = Math.cos(v.a), t = this.run.t;
      const fl = (px, k) => { const f = 0.85 + 0.15 * Math.sin(t * 37 + px * 9); return [v.x + px * c + 1.1 * s, v.y + px * s - 1.1 * c, 0.3, 3 + 8 * k, 3.4 * k * f, 1.7 * k * f, 0.55 * k * f]; };
      const lx = Math.cos(v.yaw) * 1.6;
      return [fl(-1.05, v.tl), fl(1.05, v.tr), [v.x + lx * c - 0.84 * s, v.y + lx * s + 0.84 * c, 0.8, 7, 0.9, 0.62, 0.3]];
    },
    decorate(o) {
      const W = this.W, next = this.R.next, n = W.gates.length, t = this.run.t;
      const M = G.SLED.gates(W);
      o.gates = W.gates.map((g, i) => M[i][i < next ? 'done' : i === next ? 'next' : 'later']);
      const g = W.gates[next];
      if (g && o.lights.length < 4) o.lights.push([g.x, g.y, 1.2, 0.9 * g.gap + 2, 1.3, 0.95, 0.4]);
      o.others = [];
      for (const q of this.seats) {
        const v = q.vis;
        if (q.i === this.me || !v || !v.show) continue;
        o.others.push({ x: v.x, y: v.y, a: v.a, yaw: v.yaw, tl: v.tl, tr: v.tr, col: q.i, show: true, lights: this.sledLights(v) });
        const b = S.surfaceBelow(W, v.x, v.y - 0.85, 30);
        if (b && b.tag !== 'water' && o.shades.length < 8) { const h = v.y - 0.85 - b.y; o.shades.push([v.x, b.y, 1.7 + h * 0.06, G.clamp(0.6 * (1 - h / 24), 0, 0.6)]); }
      }
    },
    render3d() { this.run.frame(); },

    // ---------- the HUD ----------
    render(ctx) {
      const u = G.u, sf = G.safe, W = G.W, H = G.H, run = this.run, F = this.R.F, Wd = this.W, n = Wd.gates.length;
      const g = { inL: this.inL, inR: this.inR, showHalves: this.showHalves, sp: run.sp, gap: run.gap };
      if (this.phase !== 'over') { G.HUD.halves(ctx, g); G.HUD.warn(ctx, F, g); }
      // the others: a name over the sleigh, or a marker at the edge when out of sight
      for (const q of this.seats) {
        const v = q.vis;
        if (q.i === this.me || !v || !v.show || this.phase === 'count') continue;
        if (!G.HUD.edge(ctx, v.x, v.y, P(q.i).css, null, true)) {
          const p = G.R.toScreen([v.x, v.y + 1.9, 0]);
          if (p) UI.text(ctx, q.kind === 'cpu' ? P(q.i).name + ' · CPU' : P(q.i).name, p.x, p.y, { size: 11 * u, weight: 900, align: 'center', color: P(q.i).css, alpha: 0.9 });
        }
      }
      // the arrow to the next gate
      const ng = Wd.gates[this.R.next];
      if (ng && !F.dead && this.phase !== 'over') G.HUD.edge(ctx, ng.x, ng.y, [1, 0.82, 0.35], Math.round(Math.hypot(ng.x - F.x, ng.y - F.y)) + ' m');
      // the top row: the course and the gates (left), the clock (middle), the menu (right)
      const pad = 10 * u, top = sf.t + pad, left = sf.l + pad, right = W - sf.r - pad, bw = 44 * u, narrow = W < 620 * u;
      this.pauseBtn = { x: right - bw, y: top, w: bw, h: bw, icon: 'pause', round: true };
      if (this.phase !== 'over' && !this.lost) UI.button(ctx, this.pauseBtn, false, false);
      const cx = narrow ? right - bw - 70 * u : W / 2;
      UI.text(ctx, G.fmtT(this.R.done ? this.R.finT : this.clockStop != null ? this.clockStop : this.R.time), cx, top + bw / 2, { size: 24 * u, weight: 900, align: 'center', color: this.R.started ? '#ffffff' : '#c8d4ff' });
      const pw = Math.min(narrow ? cx - 60 * u - left : 260 * u, 260 * u), ph = 52 * u;
      UI.panel(ctx, left, top, pw, ph, 12 * u, 0.6);
      ctx.fillStyle = P(this.me).css; ctx.fillRect(left + 8 * u, top + 9 * u, 4 * u, ph - 18 * u);
      UI.text(ctx, Wd.name + '  ·  ' + Wd.place.toUpperCase(), left + 18 * u, top + 15 * u, { size: UI.fitSize(ctx, Wd.name + '  ·  ' + Wd.place.toUpperCase(), 10.5 * u, pw - 26 * u, 800), weight: 800, color: '#ffd36a', spacing: 1.2 });
      const gt = this.R.done ? KAL.t('I MÅL', 'FINISHED') : KAL.t('PORT ', 'GATE ') + Math.min(n, this.R.next + 1) + ' / ' + n;
      UI.text(ctx, gt, left + 18 * u, top + 36 * u, { size: 17 * u, weight: 900 });
      // the places (the right column starts after the longest name, so a long one never runs into it)
      let y = top + ph + 16 * u;
      const rows = this.places.map((o) => {
        const q = this.seats[o.i], mine = o.i === this.me;
        const st = q.left ? KAL.t('UTE', 'OUT') : q.fin ? G.fmtT(q.fin.time) : q.away && !mine ? KAL.t('BORTE', 'AWAY') : (o.i === this.me ? this.R.next : q.R ? q.R.next : q.next) + '/' + n;
        return { o, q, mine, st, name: mine ? KAL.t('DEG', 'YOU') : P(o.i).name };
      });
      let nw = 0, sw = 0;
      for (const r of rows) { nw = Math.max(nw, UI.measure(ctx, r.name, 12.5 * u, 800)); sw = Math.max(sw, UI.measure(ctx, r.st, 12.5 * u, 800)); }
      const sx = Math.max(left + 128 * u, left + 41 * u + nw + 10 * u + sw);
      for (const r of rows) {
        const { o, q, mine, st } = r, k = this.placeOf(o.i);
        ctx.globalAlpha = q.left ? 0.45 : 1;
        UI.text(ctx, k + '.', left + 6 * u, y, { size: 13 * u, weight: 900, color: mine ? '#ffe08a' : '#ffffff' });
        ctx.fillStyle = P(o.i).css; ctx.beginPath(); ctx.arc(left + 30 * u, y - 1, 5.5 * u, 0, Math.PI * 2); ctx.fill();
        UI.text(ctx, r.name, left + 41 * u, y, { size: 12.5 * u, weight: 800, color: mine ? '#ffe08a' : P(o.i).css });
        UI.text(ctx, st, sx, y, { size: 12.5 * u, weight: 800, align: 'right', color: q.away && !mine && !q.left && !q.fin ? '#ffb0a0' : '#dfe8ff' });
        ctx.globalAlpha = 1;
        y += 19 * u;
      }
      this.listBottom = y;
      G.HUD.msgs(ctx, run.msgs, Math.max(H * 0.3, y + 14 * u));
      // the countdown
      if (this.phase === 'count' || (this.goT && this.now() - this.goT < 900)) {
        const T = this.now(), k = Math.ceil((this.m.at - T) / 1000);
        const txt = this.phase === 'count' ? (k > 3 ? KAL.t('KLAR …', 'READY …') : String(k)) : KAL.t('KJØR!', 'GO!');
        const f = this.phase === 'count' ? 1 - ((this.m.at - T) / 1000 - (k - 1)) : (T - this.goT) / 900;
        const sz = Math.min((txt.length > 1 ? 54 : 88) * u, H * 0.2) * (1 + 0.15 * (1 - f));
        UI.text(ctx, txt, W / 2, H * 0.6, { size: sz, weight: 900, align: 'center', color: this.phase === 'count' ? '#ffffff' : '#7ef0a0', alpha: this.phase === 'count' ? 1 : 1 - f, spacing: 3 });
      }
      // home: the place, and how long the others have
      if (this.R.done && this.phase !== 'over') {
        const q = this.seats[this.me];
        UI.text(ctx, KAL.t((this.myPlace || '?') + '. PLASS', this.myPlace ? G.ord(this.myPlace).toUpperCase() + ' PLACE' : '? PLACE') + '  ·  ' + G.fmtT(q.fin ? q.fin.time : this.R.finT), W / 2, H - sf.b - 52 * u, { size: 18 * u, weight: 900, align: 'center', color: '#ffe08a' });
        const left2 = this.firstFin ? Math.max(0, LAST - (this.now() - this.firstFin) / 1000) : 0;
        UI.text(ctx, KAL.t('Venter på de andre', 'Waiting for the others') + (left2 > 0 ? KAL.t(' · løpet stenges om ', ' · the race closes in ') + Math.ceil(left2) + ' s' : ' …'), W / 2, H - sf.b - 28 * u, { size: 13 * u, weight: 700, align: 'center', color: '#c8d4ff' });
      } else if (this.firstFin && this.phase === 'race' && !this.R.done) {
        const left2 = Math.max(0, LAST - (this.now() - this.firstFin) / 1000);
        UI.text(ctx, KAL.t('Løpet stenges om ', 'The race closes in ') + Math.ceil(left2) + ' s', W / 2, H - sf.b - 28 * u, { size: 14 * u, weight: 900, align: 'center', color: left2 < 10 && Math.sin(G.time * 8) > 0 ? '#ff8a7a' : '#ffe08a' });
      }
      if (this.menu) this.drawMenu(ctx);
      if (this.phase === 'over' && this.overT > 1.2 && !this.lost) this.drawResult(ctx);
      if (this.lost) this.drawLost(ctx);
      else if (!this.host && this.N.awayNow) this.drawAway(ctx);
    },
    // (guest) no link to the host: we fly on, and try to come back
    drawAway(ctx) {
      const u = G.u, W = G.W, left = Math.ceil(this.N.room.awayLeft());
      // (at the bottom while flying: the sleigh is in the middle and the places at the top; above the result when over)
      const y = this.phase === 'over' ? G.safe.t + 26 * u : G.H - G.safe.b - (this.R.done || this.firstFin ? 104 : 48) * u, txt = KAL.t('Mistet nettet – kobler til igjen …', 'Lost the network – reconnecting …');
      const fs = UI.fitSize(ctx, txt, 15 * u, W - 60 * u, 900), w = Math.min(W - 24 * u, UI.measure(ctx, txt, fs, 900) + 60 * u);
      UI.fillRR(ctx, W / 2 - w / 2, y - 20 * u, w, 50 * u, 12 * u, 'rgba(40,10,10,0.78)', 'rgba(255,170,150,0.6)', 1.5);
      UI.text(ctx, txt, W / 2, y, { size: fs, weight: 900, align: 'center', color: '#ffd0c0', alpha: 0.7 + 0.3 * Math.sin(G.time * 5) });
      UI.text(ctx, KAL.t('Fly videre! ', 'Keep flying! ') + left + ' s', W / 2, y + 19 * u, { size: 12 * u, weight: 800, align: 'center', color: '#ffe8de' });
    },
    // ---------- the menu while racing (the race goes on unless it is you against the CPU) ----------
    openMenu() {
      if (this.phase === 'over' || this.lost) return;
      this.menu = true; G.input.releaseAll(); this.ptrSide.clear(); this.keysL = this.keysR = false;
      const u = G.u, bw = Math.min(300 * u, G.W - 40 * u), bh = 50 * u, x = G.W / 2 - bw / 2;
      let y = G.H / 2 - 60 * u;
      const mk = (label, icon, action, primary) => { const b = { x, y, w: bw, h: bh, label, icon, action, primary }; y += bh + 12 * u; return b; };
      this.buttons = this.host ? [
        mk(KAL.t('FORTSETT', 'CONTINUE'), 'play', () => this.closeMenu(), true),
        mk(this.solo ? KAL.t('TILBAKE TIL ROMMET', 'BACK TO THE ROOM') : KAL.t('AVBRYT LØPET FOR ALLE', 'STOP THE RACE FOR ALL'), 'list', () => this.N.toLobby()),
        mk(KAL.t('STENG ROMMET', 'CLOSE THE ROOM'), 'back', () => { this.N.close(); G.setScene('kappNet', {}); }),
      ] : [
        mk(KAL.t('FORTSETT', 'CONTINUE'), 'play', () => this.closeMenu(), true),
        mk(KAL.t('FORLAT LØPET', 'LEAVE THE RACE'), 'back', () => { this.N.close(); G.setScene('kappNet', {}); }),
      ];
      this.buttons.forEach((b) => { b.mates = this.buttons; });
      this.focus = 0;
    },
    closeMenu() { this.menu = false; this.buttons = []; },
    drawMenu(ctx) {
      const u = G.u;
      UI.dim(ctx, 0.55);
      UI.text(ctx, this.solo ? KAL.t('PAUSE', 'PAUSED') : KAL.t('MENY', 'MENU'), G.W / 2, this.buttons[0].y - 46 * u, { size: 30 * u, weight: 900, align: 'center', spacing: 3, color: '#ffe6a8' });
      if (!this.solo) UI.text(ctx, KAL.t('Løpet går videre mens du er her!', 'The race goes on while you are here!'), G.W / 2, this.buttons[0].y - 18 * u, { size: 13 * u, weight: 700, align: 'center', color: '#ffb0a0' });
      this.drawButtons(ctx);
    },
    // ---------- the result ----------
    layoutOver() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, bh = 50 * u, y = H - sf.b - bh - 16 * u;
      if (this.host) {
        const bw = Math.min(200 * u, (W - 60 * u) / 3), x0 = W / 2 - (bw * 3 + 24 * u) / 2;
        this.buttons = [
          { x: x0, y, w: bw, h: bh, label: KAL.t('STENG', 'CLOSE'), icon: 'back', sfx: 'back', action: () => { this.N.close(); G.setScene('kappNet', {}); } },
          { x: x0 + bw + 12 * u, y, w: bw, h: bh, label: KAL.t('NY BANE', 'NEW COURSE'), icon: 'list', action: () => this.N.toLobby() },
          { x: x0 + 2 * (bw + 12 * u), y, w: bw, h: bh, label: KAL.t('OMKAMP', 'REMATCH'), icon: 'restart', primary: true, action: () => this.N.startRace() },
        ];
        this.focus = 2;
      } else {
        const bw = Math.min(240 * u, W - 40 * u);
        this.buttons = [{ x: W / 2 - bw / 2, y, w: bw, h: bh, label: KAL.t('FORLAT', 'LEAVE'), icon: 'back', sfx: 'back', action: () => { this.N.close(); G.setScene('kappNet', {}); } }];
        this.focus = 0;
      }
      this.buttons.forEach((b) => { b.mates = this.buttons; });
    },
    drawResult(ctx) {
      const u = G.u, W = G.W, sf = G.safe, a = G.clamp((this.overT - 1.2) * 3, 0, 1), rows = this.result || [];
      ctx.globalAlpha = a;
      UI.dim(ctx, 0.5);
      const bottom = this.buttons[0].y - 14 * u, lh = Math.min(34 * u, (bottom - sf.t - 110 * u) / Math.max(1, rows.length));
      const pw = Math.min(W - 30 * u, 440 * u), px = W / 2 - pw / 2, ph = 84 * u + lh * rows.length, top = Math.max(sf.t + 10 * u, (sf.t + bottom) / 2 - ph / 2);
      UI.panel(ctx, px, top, pw, ph, 18 * u, 0.8);
      UI.text(ctx, this.W.name + '  ·  ' + this.W.place, W / 2, top + 26 * u, { size: 12.5 * u, weight: 800, align: 'center', color: '#ffd36a', spacing: 2 });
      const me = rows.find((r) => r.i === this.me), head = me && me.place === 1 ? KAL.t('DU VANT!', 'YOU WON!') : me && me.place ? KAL.t(me.place + '. PLASS', G.ord(me.place).toUpperCase() + ' PLACE') : KAL.t('RESULTAT', 'RESULT');
      UI.text(ctx, head, W / 2, top + 56 * u, { size: 26 * u, weight: 900, align: 'center', spacing: 2, color: me && me.place === 1 ? '#ffe08a' : '#ffffff' });
      let y = top + 84 * u + lh * 0.35;
      const fs = Math.min(15 * u, lh * 0.5);
      for (const r of rows) {
        const mine = r.i === this.me;
        if (mine) UI.fillRR(ctx, px + 8 * u, y - lh * 0.45, pw - 16 * u, lh * 0.9, 8 * u, 'rgba(255,211,74,0.12)');
        UI.text(ctx, r.place ? r.place + '.' : '–', px + 20 * u, y, { size: fs, weight: 900, color: r.place === 1 ? '#ffd36a' : '#ffffff' });
        ctx.fillStyle = P(r.i).css; ctx.beginPath(); ctx.arc(px + 52 * u, y - 1, 6 * u, 0, Math.PI * 2); ctx.fill();
        UI.text(ctx, this.name(r.i), px + 64 * u, y, { size: UI.fitSize(ctx, this.name(r.i), fs, pw * 0.5, 800), weight: 800, color: mine ? '#ffe08a' : P(r.i).css });
        const t = r.time != null ? G.fmt2(r.time) : r.left ? KAL.t('FORLOT', 'LEFT') : KAL.t('IKKE I MÅL (', 'NOT HOME (') + r.gates + '/' + this.W.gates.length + ')';
        UI.text(ctx, t, px + pw - 18 * u, y, { size: UI.fitSize(ctx, t, fs, pw * 0.36, 800), weight: 800, align: 'right', color: r.time != null ? '#ffffff' : '#8f9cc8' });
        y += lh;
      }
      if (!this.host) UI.text(ctx, KAL.t('Venter på verten …', 'Waiting for the host …'), W / 2, this.buttons[0].y - 14 * u, { size: 13 * u, weight: 700, align: 'center', color: '#c8d4ff', alpha: 0.65 + 0.35 * Math.sin(G.time * 3) });
      ctx.globalAlpha = 1;
      this.drawButtons(ctx);
    },
    // ---------- the host is gone ----------
    layoutLost() {
      const u = G.u, bw = Math.min(260 * u, G.W - 40 * u);
      this.buttons = [{ x: G.W / 2 - bw / 2, y: G.H * 0.58, w: bw, h: 52 * u, label: KAL.t('TIL MENYEN', 'TO THE MENU'), icon: 'back', primary: true, action: () => G.setScene('kappNet', {}) }];
      this.focus = 0;
    },
    drawLost(ctx) {
      const u = G.u, b = this.buttons[0], bye = this.lost === 'bye';
      const head = bye ? KAL.t('VERTEN STENGTE ROMMET', 'THE HOST CLOSED THE ROOM') : KAL.t('MISTET KONTAKTEN MED VERTEN', 'LOST CONTACT WITH THE HOST'), sub = bye ? KAL.t('Takk for løpet!', 'Thanks for the race!') : KAL.t('Løpet er avbrutt.', 'The race was stopped.');
      UI.dim(ctx, 0.55);
      const pw = Math.min(420 * u, G.W - 24 * u), ph = b.y + b.h + 18 * u - (b.y - 96 * u), top = b.y - 96 * u;
      UI.panel(ctx, G.W / 2 - pw / 2, top, pw, ph, 18 * u, 0.88);
      UI.text(ctx, head, G.W / 2, top + 34 * u, { size: UI.fitSize(ctx, head, 22 * u, pw - 36 * u, 900), weight: 900, align: 'center', color: '#ffb0a0' });
      UI.text(ctx, sub, G.W / 2, top + 64 * u, { size: 14 * u, weight: 700, align: 'center', color: '#c8d4ff' });
      this.drawButtons(ctx);
    },
    // ---------- input ----------
    side(ptr) { return ptr.x < G.W / 2 ? 'L' : 'R'; },
    onPointerDown(ptr) {
      if (this.menu || this.phase === 'over' || this.lost) { this.menuDown(ptr); return; }
      const b = this.pauseBtn;
      if (b && UI.inRect({ x: b.x - 8, y: b.y - 8, w: b.w + 16, h: b.h + 16 }, ptr.x, ptr.y)) { ptr.pause = true; return; }
      this.ptrSide.set(ptr.id, this.side(ptr));
      G.maybeFullscreen();
    },
    onPointerMove(ptr) { if (!this.menu && this.ptrSide.has(ptr.id)) this.ptrSide.set(ptr.id, this.side(ptr)); },
    onPointerUp(ptr, cancel) {
      if (ptr.pause && !cancel) { G.audio.sfx('select'); this.openMenu(); return; }
      this.ptrSide.delete(ptr.id);
      if (this.menu || this.phase === 'over' || this.lost) this.menuUp(ptr, cancel);
    },
    onKey(code, down) {
      if (this.menu || this.phase === 'over' || this.lost) {
        if (down && this.menu && (code === 'Escape' || code === 'GpStart' || code === 'GpB')) { this.closeMenu(); return; }
        this.menuKey(code, down); return;
      }
      if (code === 'Escape' || code === 'GpStart' || code === 'KeyP') { if (down) this.openMenu(); return; }
      const k = G.input.keys;
      this.keysL = k.has('ArrowLeft') || k.has('KeyA') || k.has('ArrowUp') || k.has('KeyW') || k.has('Space') || k.has('GpLB') || k.has('GpA');
      this.keysR = k.has('ArrowRight') || k.has('KeyD') || k.has('ArrowUp') || k.has('KeyW') || k.has('Space') || k.has('GpRB') || k.has('GpA');
    },
    onBack() { if (this.lost) G.setScene('kappNet', {}); else if (this.menu) this.closeMenu(); else if (this.phase !== 'over') this.openMenu(); },
    onHide() { if (this.solo && this.phase !== 'over') this.openMenu(); },
    onResize() { if (this.phase === 'over') this.layoutOver(); else if (this.lost) this.layoutLost(); else if (this.menu) { this.closeMenu(); this.openMenu(); } },
  });
})();
