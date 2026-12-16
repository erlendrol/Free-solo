'use strict';
/* SCENES — the title (a battle between CPU players goes on behind the logo while the polka plays), the setup of a
   free battle (up to four seats on one device: side, human or CPU at three levels; the field and a new one at the
   tap of a button, with a picture of it; the rules), the campaign map, help and settings. */
(function () {
  const G = window.G;
  const UI = G.ui;
  const say = G.say;

  // ---------- the backdrop: a battle between CPU players ----------
  const BACK = (G.BACK = {
    m: null, t: 0, n: Math.floor(Math.random() * 5),
    next() {
      const th = G.Maps.THEMES[this.n++ % G.Maps.THEMES.length];
      const f = G.FACTION_IDS.slice().sort(() => Math.random() - 0.5);
      const nt = Math.random() < 0.35 ? 3 : 2;
      const teams = [];
      for (let i = 0; i < nt; i++) teams.push({ faction: f[i], color: i, ctrl: 'cpu', level: 1 + (Math.random() < 0.5 ? 1 : 0) });
      this.m = new G.Match({ cfg: { theme: th, seed: (Math.random() * 1e9) >>> 0, teams, per: 3, hp: 100, turnTime: 30, crates: true, sudden: 7 }, demo: true });
      this.t = 0;
      this.fit();
      this.m.view.snapToTarget();
    },
    fit() {
      if (!this.m) return;
      const v = this.m.view;
      v.resize();
      v.userZ = v.zf * (G.portrait ? 1.5 : 1.02);
      v.padB = G.portrait ? G.H * 0.26 : G.H * 0.08;
    },
    ensure() { if (!this.m) this.next(); },
    update(dt) {
      this.ensure();
      this.t += dt;
      this.m.update(dt, null);
      if ((this.m.b.over && this.m.t - this.m.overT > 4) || this.t > 300) this.next();
      G.audio.update({ wind: this.m.b.wind / 300 }, dt);
    },
    render(ctx) { this.ensure(); this.m.draw(ctx, 1 / 60, true); },
  });
  const vignette = (ctx, a) => {
    const g = ctx.createLinearGradient(0, 0, 0, G.H);
    g.addColorStop(0, `rgba(2,4,16,${0.5 * a})`); g.addColorStop(0.32, 'rgba(2,4,16,0)'); g.addColorStop(0.68, 'rgba(2,4,16,0)'); g.addColorStop(1, `rgba(2,4,16,${0.62 * a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
  };
  const backBtn = (scene) => { const u = G.u, s = 44 * u; return { x: G.safe.l + 12 * u, y: G.safe.t + 12 * u, w: s, h: s, icon: 'back', round: true, action: () => scene.onBack(), sfx: 'back' }; };
  const common = {
    update(dt) { BACK.update(dt); },
    onPointerDown(ptr) { this.menuDown(ptr); G.maybeFullscreen(); },
    onPointerUp(ptr, cancel) { this.menuUp(ptr, cancel); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'GpB' || code === 'Backspace')) { G.audio.sfx('back'); this.onBack(); return; } this.menuKey(code, down); },
    onResize() { BACK.fit(); this.layout(); },
    backdrop(ctx, dim) { BACK.render(ctx); vignette(ctx, 1); if (dim) UI.dim(ctx, dim); },
  };
  const title = (ctx, s) => UI.text(ctx, s, G.W / 2, G.safe.t + 34 * G.u, { size: UI.fitSize(ctx, s, 24 * G.u, G.W - 140 * G.u, 900), weight: 900, align: 'center', spacing: 3, color: '#e8f2ff' });

  // ---------- title ----------
  G.scenes.title = G.menuScene(Object.assign({}, common, {
    enter() {
      this.t = 0;
      G.audio.music(true, 1);
      if (BACK.m) BACK.fit();
      this.layout();
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, port = G.portrait, sf = G.safe;
      const it = (label, icon, action, primary) => ({ label, icon, action, primary });
      const save = G.store.get('battle', null);
      const items = [];
      if (save && save.s) items.push(it(say('FORTSETT', 'CONTINUE'), 'continue', () => { G.setScene('play', { save }); }, true));
      items.push(it(say('KAMP', 'BATTLE'), 'play', () => G.setScene('setup', {}), !save));
      items.push(it(say('FELTTOG', 'CAMPAIGN'), 'flag', () => G.setScene('camp', {})));
      items.push(it(say('PÅ NETT', 'ONLINE'), 'net', () => G.setScene('net', {})));
      const small = [
        it(say('HVORDAN', 'HOW TO'), 'help', () => G.setScene('help', {})),
        it(say('INNSTILLINGER', 'SETTINGS'), 'gear', () => G.setScene('settings', {})),
        it(say('KALENDER', 'CALENDAR'), 'cal', () => G.toCalendar()),
      ];
      const gap = 10 * u, put = (q, x, y, w, h, o) => Object.assign(q, { x, y, w, h }, o || {});
      if (port) {
        const w = Math.min(W - sf.l - sf.r - 40 * u, 380 * u), x = W / 2 - w / 2, h1 = 56 * u, h2 = 50 * u, h3 = 58 * u;
        let y = H - sf.b - 14 * u - h3 - gap - h2 - (save ? h1 + gap : 0);
        if (save) { put(items[0], x, y, w, h1, { big: true }); y += h1 + gap; }
        const row = items.slice(save ? 1 : 0), w3 = (w - 2 * gap) / 3;
        row.forEach((q, k) => { put(q, x + k * (w3 + gap), y, w3, h2, { fs: Math.min(15 * u, w3 * 0.13) }); q.mates = row; });
        y += h2 + gap;
        small.forEach((q, k) => put(q, x + k * (w3 + gap), y, w3, h3, { stack: true }));
      } else {
        const bh = H < 430 * u ? 46 * u : 52 * u, w = Math.min(230 * u, (W - sf.l - sf.r - 60 * u - 2 * gap) / 3), x0 = W / 2 - (3 * w + 2 * gap) / 2;
        const y0 = H - sf.b - (H < 430 * u ? 10 : 22) * u - 2 * bh - gap;
        const top = items;
        const tw = items.length === 3 ? w : (3 * w + 2 * gap - (items.length - 1) * gap) / items.length;
        top.forEach((q, k) => put(q, x0 + k * (tw + gap), y0, tw, bh));
        small.forEach((q, k) => put(q, x0 + k * (w + gap), y0 + bh + gap, w, bh));
        top.forEach((q) => { q.mates = top; }); small.forEach((q) => { q.mates = small; });
      }
      this.buttons = items.concat(small);
      this.focus = 0;
    },
    update(dt) { this.t += dt; BACK.update(dt); },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H;
      this.backdrop(ctx, 0);
      const size = Math.min(W / (UI.logoRatio() * 1.2), 92 * u, H * 0.15);
      const ly = G.portrait ? H * 0.17 : Math.max(G.safe.t + size * 0.95, H * 0.19);
      UI.logo(ctx, W / 2, ly, size, this.t);
      const tag = say('JULENS STØRSTE SNØBALLKRIG I TRONDHEIM', 'THE GREATEST SNOWBALL FIGHT IN TRONDHEIM');
      UI.text(ctx, tag, W / 2, ly + size * 0.74, { size: UI.fitSize(ctx, tag, Math.max(11, size * 0.19), W - 30 * u - tag.length * 3, 800), weight: 800, align: 'center', color: '#cfe6ff', spacing: 3 });
      const st = G.CAMP.total();
      if (st > 0) UI.text(ctx, '★ ' + st + ' / ' + G.CAMP.list.length * 3, W - G.safe.r - 14 * u, G.safe.t + 22 * u, { size: 14 * u, weight: 900, align: 'right', color: '#ffd36a' });
      if (G.store.get('gold', false)) G.art.weaponIcon(ctx, 'gold', G.safe.l + 22 * u, G.safe.t + 22 * u, 22 * u);
      this.drawButtons(ctx);
    },
    onBack() { G.toCalendar(); },
  }));

  // ---------- setup of a free battle ----------
  const CTRL = ['human', 'cpu0', 'cpu1', 'cpu2', 'off'];
  const ctrlName = (c) => ({ human: say('MENNESKE', 'HUMAN'), cpu0: 'CPU ' + say('LETT', 'EASY'), cpu1: 'CPU ' + say('MIDDELS', 'MEDIUM'), cpu2: 'CPU ' + say('VANSKELIG', 'HARD'), off: say('– LEDIG –', '– EMPTY –') }[c]);
  const OPT = {
    per: [1, 2, 3, 4, 5], hp: [50, 100, 150, 200], turnTime: [30, 45, 60, 90, 0], sudden: [8, 12, 16, 0], wind: [0, 0.6, 1, 1.5], crates: [true, false],
  };
  const THEMES = G.Maps.THEMES.concat(['random']);
  const defaultSetup = () => ({
    seats: [{ f: 'nisse', c: 'human' }, { f: 'troll', c: 'cpu1' }, { f: 'snomann', c: 'off' }, { f: 'pepper', c: 'off' }],
    theme: 'random', seed: (Math.random() * 1e9) >>> 0, per: 3, hp: 100, turnTime: 45, sudden: 12, wind: 1, crates: true,
  });
  // On several devices (p.net) the same screen is the room: the host sets it up, every guest sees it and picks its
  // own side; the seats show who plays them.
  const netCtrlName = (q, i, me) => {
    const you = i === me ? say(' (DEG)', ' (YOU)') : '';
    if (q.c === 'host' || q.c === 'guest') return G.netPlayerName(q, i) + you + (q.away ? say(' · BORTE', ' · AWAY') : '');
    return ctrlName(q.c);
  };
  G.scenes.setup = G.menuScene(Object.assign({}, common, {
    enter(p) {
      this.net = p && p.net ? G.krig : null;
      if (p && p.net && !this.net) { G.setScene('net', {}); return; }
      this.map = null; this.preview = null;
      if (this.net) { this.fromNet(); this.layout(); return; }
      const s = G.store.get('setup', null);
      this.s = Object.assign(defaultSetup(), s || {});
      if (!Array.isArray(this.s.seats) || this.s.seats.length !== 4) this.s.seats = defaultSetup().seats;
      this.s.seed = (Math.random() * 1e9) >>> 0;
      this.layout();
    },
    // the room's settings, as this screen shows them
    fromNet() {
      const N = this.net;
      this.s = Object.assign({}, N.setup, { seats: (N.seats || []).map((q) => ({ f: q.f, c: q.kind, name: q.name, away: q.away })) });
    },
    onNetLobby() { if (!this.net) return; const f = this.focus; this.fromNet(); this.layout(); this.focus = Math.min(f, this.buttons.length - 1); },
    onNetLeave() { this.onNetLobby(); },
    onNetAway() { this.onNetLobby(); },
    onNetLost(why) { G.setScene('net', { msg: (why === 'bye' ? G.NET_WHY.bye : G.NET_WHY.lost)() }); },
    onNetFail(why) { G.setScene('net', { msg: (G.NET_WHY[why] || G.NET_WHY.noconnect)(this.net ? this.net.code : '') }); },
    save() { if (!this.net) G.store.set('setup', this.s); },
    active() { return this.s.seats.filter((q) => q.c !== 'off'); },
    buildMap() {
      const s = this.s;
      const th = s.theme === 'random' ? G.Maps.THEMES[s.seed % G.Maps.THEMES.length] : s.theme;
      if (this.map && this.map.theme === th && this.map.seed === s.seed) return;
      this.map = G.Maps.build(th, s.seed);
      // a little picture of the field
      const T = this.map.terrain, top = Math.max(0, this.map.top - 30), bot = T.water + 8;
      const pw = 360, ph = Math.round((pw * (bot - top)) / T.w);
      const [c, x] = G.makeCanvas(pw, ph);
      const img = x.createImageData(pw, ph), d32 = new Uint32Array(img.data.buffer);
      for (let py = 0; py < ph; py++) for (let px = 0; px < pw; px++) {
        const wx = Math.floor((px / pw) * T.w), wy = Math.floor(top + (py / ph) * (bot - top));
        const i = wy * T.w + wx;
        d32[py * pw + px] = T.t[i] ? T.c[i] | 0xff000000 : wy >= T.water ? 0xff6a3a1a : 0x00000000;
      }
      x.putImageData(img, 0, 0);
      this.preview = c;
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, s = this.s;
      const gap = 8 * u, port = G.portrait || W < 620 * u;
      const btns = [];
      const N = this.net, host = !N || N.host;
      const relayout = () => { const f = this.focus; this.save(); this.layout(); this.focus = f; };
      const nope = () => G.audio.sfx('back');
      const seatRows = s.seats.map((q, i) => {
        const col = G.COLORS[i];
        const fb = { label: () => G.factionName(q.f), chip: col.c, on: q.c !== 'off', sfx: 'blip', action: () => {
          if (N) {
            if (N.host && q.c !== 'guest') N.cycleFaction(i);
            else if (!N.host && i === N.me) N.room.toHost({ t: 'fac' });
            else nope();
            return;
          }
          const ids = G.FACTION_IDS; q.f = ids[(ids.indexOf(q.f) + 1) % ids.length]; relayout();
        } };
        const cb = { label: () => (N ? netCtrlName(q, i, N.me) : ctrlName(q.c)), sfx: N && !N.host ? 'back' : 'select', action: () => {
          if (N) { if (N.host && q.c !== 'host' && q.c !== 'guest') N.cycleKind(i); else nope(); return; }
          let k = (CTRL.indexOf(q.c) + 1) % CTRL.length;
          // at least two seats must play
          if (CTRL[k] === 'off' && this.active().length <= 2) k = 0;
          q.c = CTRL[k]; relayout();
        } };
        return [fb, cb];
      });
      const themeName = () => (s.theme === 'random' ? say('TILFELDIG', 'RANDOM') : G.Maps.name(s.theme));
      const set = (k, v) => { if (N) { if (N.host) N.setOpt(k, v); else nope(); return; } s[k] = v; relayout(); };
      const mapB = { label: () => say('SLAGMARK: ', 'FIELD: ') + themeName(), icon: 'flag', action: () => set('theme', THEMES[(THEMES.indexOf(s.theme) + 1) % THEMES.length]) };
      const newB = { label: () => say('NYTT KART', 'NEW MAP'), icon: 'restart', action: () => { if (N) { if (N.host) N.newMap(); else nope(); return; } s.seed = (Math.random() * 1e9) >>> 0; relayout(); } };
      const cyc = (k) => () => { const L = OPT[k]; set(k, L[(L.indexOf(s[k]) + 1) % L.length]); };
      const opts = [
        { label: () => say('PÅ HVERT LAG: ', 'PER TEAM: ') + s.per, action: cyc('per') },
        { label: () => say('KREFTER: ', 'STRENGTH: ') + s.hp, action: cyc('hp') },
        { label: () => say('TID: ', 'TIME: ') + (s.turnTime ? s.turnTime + ' s' : '∞'), action: cyc('turnTime') },
        { label: () => say('SNØSTORM: ', 'BLIZZARD: ') + (s.sudden ? say('RUNDE ', 'ROUND ') + s.sudden : say('AV', 'OFF')), action: cyc('sudden') },
        { label: () => say('VIND: ', 'WIND: ') + ({ 0: say('INGEN', 'NONE'), 0.6: say('SVAK', 'LIGHT'), 1: say('VANLIG', 'NORMAL'), 1.5: say('STERK', 'STRONG') })[s.wind], action: cyc('wind') },
        { label: () => say('PAKKER: ', 'PRESENTS: ') + (s.crates ? say('PÅ', 'ON') : say('AV', 'OFF')), action: cyc('crates') },
      ];
      const start = { label: () => say('START', 'START'), icon: 'play', primary: true, big: true, action: () => this.start() };
      // (a guest waits for the host: the place of START shows that)
      if (!host) Object.assign(start, { hidden: true, primary: false });
      const top = sf.t + 66 * u, bot = H - sf.b - 12 * u;
      const fit = (q, x, y, w, h) => Object.assign(q, { x, y, w, h, fs: Math.min(14 * u, h * 0.34) });
      if (port) {
        const w = Math.min(W - sf.l - sf.r - 28 * u, 520 * u), x = W / 2 - w / 2;
        const pvH = Math.min(w / 2.9, H * 0.16);
        const rows = 4 + 1 + 3 + 1;
        const rh = Math.min(48 * u, (bot - top - pvH - gap * (rows + 1)) / rows);
        let y = top;
        const fw = w * 0.5;
        for (const [fb, cb] of seatRows) { fit(fb, x, y, fw - gap / 2, rh); fit(cb, x + fw + gap / 2, y, w - fw - gap / 2, rh); y += rh + gap; }
        this.pvR = { x, y, w, h: pvH }; y += pvH + gap;
        fit(mapB, x, y, w * 0.62 - gap / 2, rh); fit(newB, x + w * 0.62 + gap / 2, y, w * 0.38 - gap / 2, rh); y += rh + gap;
        const ow = (w - gap) / 2;
        opts.forEach((q, i) => fit(q, x + (i % 2) * (ow + gap), y + Math.floor(i / 2) * (rh + gap), ow, rh));
        y += 3 * (rh + gap);
        fit(start, x, Math.min(y + gap, bot - rh * 1.15), w, Math.max(rh * 1.15, Math.min(56 * u, bot - y - gap)));
      } else {
        const cw = Math.min((W - sf.l - sf.r - 48 * u) / 2, 440 * u), xl = W / 2 - cw - 8 * u, xr = W / 2 + 8 * u;
        // left: the seats and START
        const rhL = Math.min(50 * u, (bot - top - gap * 5) / 5.3);
        let y = top;
        const fw = cw * 0.5;
        for (const [fb, cb] of seatRows) { fit(fb, xl, y, fw - gap / 2, rhL); fit(cb, xl + fw + gap / 2, y, cw - fw - gap / 2, rhL); y += rhL + gap; }
        fit(start, xl, Math.max(y + gap, bot - rhL * 1.3), cw, rhL * 1.3);
        // right: the field and the rules
        const rhR = Math.min(46 * u, rhL);
        const pvH = Math.max(40 * u, Math.min(cw / 2.9, bot - top - 4 * (rhR + gap) - gap));
        y = top;
        this.pvR = { x: xr, y, w: cw, h: pvH }; y += pvH + gap;
        fit(mapB, xr, y, cw * 0.62 - gap / 2, rhR); fit(newB, xr + cw * 0.62 + gap / 2, y, cw * 0.38 - gap / 2, rhR); y += rhR + gap;
        const ow = (cw - gap) / 2;
        opts.forEach((q, i) => fit(q, xr + (i % 2) * (ow + gap), y + Math.floor(i / 2) * (rhR + gap), ow, rhR));
      }
      for (const [fb, cb] of seatRows) btns.push(fb, cb);
      btns.push(mapB, newB, ...opts, start, backBtn(this));
      this.startR = start;
      opts.forEach((q) => { q.mates = opts; });
      seatRows.forEach(([fb, cb]) => { fb.mates = seatRows.map((r) => r[0]); cb.mates = seatRows.map((r) => r[1]); });
      this.buttons = btns;
      this.seatRows = seatRows;
      try { this.buildMap(); } catch (e) { G.log('map preview ' + e.message); }
    },
    start() {
      const s = this.s;
      if (this.net) { if (this.net.host) this.net.start(); return; }
      this.buildMap();
      const gold = G.store.get('gold', false);
      const teams = [];
      s.seats.forEach((q, i) => {
        if (q.c === 'off') return;
        const human = q.c === 'human';
        teams.push({ faction: q.f, color: i, ctrl: human ? 'human' : 'cpu', level: human ? 1 : +q.c.slice(3), ammo: human && gold ? { gold: 1 } : undefined });
      });
      const cfg = { theme: s.theme, seed: s.seed, teams, per: s.per, hp: s.hp, turnTime: s.turnTime, sudden: s.sudden, wind: s.wind, crates: s.crates, map: this.map };
      this.map = null;
      this.save();
      G.setScene('play', { cfg, mode: 'free' });
    },
    render(ctx) {
      const u = G.u, N = this.net;
      this.backdrop(ctx, 0.5);
      title(ctx, N ? say('ROM ', 'ROOM ') + N.code : say('NY KAMP', 'NEW BATTLE'));
      if (N) this.netLines(ctx);
      // the field
      const r = this.pvR;
      if (r && this.preview) {
        UI.panel(ctx, r.x, r.y, r.w, r.h, 12 * u, 0.5);
        const p = this.preview, k = Math.min((r.w - 12 * u) / p.width, (r.h - 12 * u) / p.height);
        const pw = p.width * k, ph = p.height * k;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(p, r.x + r.w / 2 - pw / 2, r.y + r.h / 2 - ph / 2, pw, ph);
      }
      const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
      this.buttons.forEach((b, i) => {
        if (b.hidden) return;
        UI.button(ctx, b, this.pressedBtn === b, kb && i === this.focus);
        if (b.chip && b.on !== false) { const d = Math.min(14 * u, b.h * 0.3); UI.fillRR(ctx, b.x + 10 * u, b.y + b.h / 2 - d / 2, d, d, d / 2, b.chip, '#ffffff', 1); }
      });
    },
    onBack() {
      if (this.net) { this.net.close(); G.setScene('net', {}); return; }
      this.save(); G.setScene('title', {});
    },
    update(dt) { BACK.update(dt); if (this.net && G.krig !== this.net) G.setScene('net', {}); },
    // the room: how it stands (under the title), and for a guest, the wait where START would be
    netLines(ctx) {
      const N = this.net, u = G.u, W = G.W, t = G.sceneTime;
      const g = N.guests(), dots = '.'.repeat(1 + (Math.floor(t * 3) % 3));
      let info;
      if (N.host) info = !N.open() ? say('Åpner rommet ', 'Opening the room ') + dots : g ? g + (g === 1 ? say(' gjest er med', ' guest has joined') : say(' gjester er med', ' guests have joined')) : say('Venter på gjester – eller start mot CPU', 'Waiting for guests – or start against the CPU');
      else info = N.awayNow ? say('Mistet nettet – kobler til igjen … ', 'Lost the network – reconnecting … ') + Math.ceil(N.room.awayLeft()) + ' s' : say('Verten setter opp kampen – trykk på laget ditt for å bytte', 'The host sets up the battle – tap your side to change it');
      UI.text(ctx, info, W / 2, G.safe.t + 58 * u, { size: UI.fitSize(ctx, info, 12.5 * u, W - 120 * u, 700), weight: 700, align: 'center', color: N.awayNow ? '#ffb0a0' : '#c8d4ff' });
      const r = this.startR;
      if (!N.host && r) {
        const w8 = say('Venter på at verten starter', 'Waiting for the host to start') + dots;
        UI.panel(ctx, r.x, r.y, r.w, r.h, Math.min(12 * u, r.h / 2.4), 0.45);
        UI.text(ctx, w8, r.x + r.w / 2, r.y + r.h / 2 + 1, { size: UI.fitSize(ctx, w8, 15 * u, r.w - 20 * u, 800), weight: 800, align: 'center', color: '#ffe6a8', shadow: false });
      }
    },
  }));

  // ---------- on several devices: make a room or join one (netgame.js; the room itself is the setup screen) ----------
  G.scenes.net = G.menuScene(Object.assign({}, common, {
    enter(p) {
      this.msg = (p && p.msg) || null; this.code = '';
      const N = G.krig;
      if (N && (N.host || N.status === 'lobby')) { G.setScene('setup', { net: true }); return; }
      this.view = N ? 'connecting' : 'menu';
      if (N) this.code = N.code;
      if (!G.Net.supported()) this.msg = say('Denne nettleseren kan dessverre ikke spille på nett.', 'Sorry, this browser cannot play online.');
      this.layout();
    },
    go(view, msg) { this.view = view; this.msg = msg || null; this.focus = 0; this.layout(); },
    leave() {
      if (G.krig) G.krig.close();
      if (this.view === 'menu') G.setScene('title', {});
      else this.go('menu');
    },
    onBack() { this.leave(); },
    makeRoom() {
      if (!G.Net.supported()) return;
      G.krig = G.KrigSession.host();
      G.setScene('setup', { net: true });
    },
    joinRoom() {
      if (this.code.length !== 4 || !G.Net.supported()) return;
      G.krig = G.KrigSession.join(this.code);
      this.go('connecting');
    },
    onNetFail(why) { this.go('code', (G.NET_WHY[why] || G.NET_WHY.noconnect)(this.code)); this.code = ''; },
    onNetLost(why) { this.go('menu', (why === 'bye' ? G.NET_WHY.bye : G.NET_WHY.lost)()); },
    onKey(code, down) {
      if (!down) return;
      if (code === 'Escape' || code === 'GpB' || (code === 'Backspace' && this.view !== 'code')) { G.audio.sfx('back'); this.onBack(); return; }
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
    layout() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, b = [backBtn(this)];
      if (this.view === 'menu') {
        const bw = Math.min(300 * u, W - 40 * u), bh = 56 * u, x = (W - bw) / 2;
        const y = Math.min(H - sf.b - 2 * bh - 30 * u, Math.max(H * 0.56, sf.t + 200 * u));
        b.push({ x, y, w: bw, h: bh, label: say('LAG ROM', 'MAKE A ROOM'), icon: 'flag', primary: true, big: true, action: () => this.makeRoom() });
        b.push({ x, y: y + bh + 12 * u, w: bw, h: bh, label: say('BLI MED', 'JOIN'), icon: 'net', big: true, action: () => this.go('code') });
      } else if (this.view === 'code') {
        const K = this.keypad();
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].forEach((k, i) => {
          const o = { x: K.x + (i % 3) * (K.k + K.g), y: K.y + Math.floor(i / 3) * (K.k + K.g), w: K.k, h: K.k, label: k, fs: K.k * 0.38, sfx: 'blip' };
          if (k === '⌫') Object.assign(o, { sfx: 'back', action: () => { this.code = this.code.slice(0, -1); this.msg = null; } });
          else if (k === 'OK') Object.assign(o, { primary: true, label: () => (this.code.length === 4 ? 'OK' : '·'), action: () => this.joinRoom() });
          else o.action = () => this.digit(k);
          b.push(o);
        });
      } else {
        const bw = Math.min(260 * u, W - 40 * u);
        b.push({ x: (W - bw) / 2, y: H * 0.62, w: bw, h: 50 * u, label: say('AVBRYT', 'CANCEL'), icon: 'back', sfx: 'back', action: () => this.leave() });
      }
      this.buttons = b;
      const k = b.findIndex((q) => q.primary);
      this.focus = k < 0 ? 0 : k;
    },
    keypad() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe;
      if (G.portrait) {
        const top = H * 0.4, g = 10 * u, k = Math.min(78 * u, (W - sf.l - sf.r - 40 * u - 2 * g) / 3, (H - sf.b - 16 * u - top - 3 * g) / 4);
        return { x: (W - 3 * k - 2 * g) / 2, y: top, k, g, bx: W / 2, by: H * 0.28 };
      }
      const g = 9 * u, k = Math.min(72 * u, (H - sf.t - sf.b - 40 * u - 3 * g) / 4);
      const x = Math.max(W * 0.55, W - sf.r - 40 * u - 3 * k - 2 * g);
      return { x, y: (H - 4 * k - 3 * g) / 2 + 10 * u, k, g, bx: x / 2 + sf.l / 2, by: H * 0.5 };
    },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, t = G.sceneTime;
      this.backdrop(ctx, 0.6);
      const line = (txt, y, o) => UI.text(ctx, txt, (o && o.x) || W / 2, y, Object.assign({ size: UI.fitSize(ctx, txt, 14 * u, ((o && o.w) || W) - 40 * u, 700), weight: 700, align: 'center', color: '#c8d4ff' }, o || {}));
      if (this.view === 'menu') {
        title(ctx, say('PÅ NETT', 'ONLINE'));
        const y = this.buttons[1].y - 150 * u;
        if (this.msg) line(this.msg, y, { color: '#ffb0a0', weight: 800 });
        else line(say('Snøballkrig mot hverandre, hver på sin mobil eller sitt nettbrett.', 'A snowball war against each other, each on your own phone or tablet.'), y);
        line(say('Helst på samme wifi – over internett går det når alle har egen IP-adresse.', 'Ideally on the same wifi – over the internet it works when everyone has their own IP address.'), y + 24 * u);
        line(say('Én lager rom – de andre blir med med koden.', 'One makes a room – the others join with the code.'), y + 48 * u);
        const lc = say('Opptil fire lag: ledige plasser kan få CPU-spillere.', 'Up to four sides: empty seats can get CPU players.');
        line(lc, y + 76 * u, { color: '#a8b4e0', size: UI.fitSize(ctx, lc, 12.5 * u, W - 40 * u, 700) });
      } else if (this.view === 'code') {
        const K = this.keypad();
        title(ctx, say('BLI MED', 'JOIN'));
        line(say('Skriv romkoden fra verten', 'Type the room code from the host'), K.by - 64 * u, { x: K.bx, w: G.portrait ? W : K.x * 2 });
        const bw = 54 * u, bh = 66 * u, gap = 12 * u, x0 = K.bx - (4 * bw + 3 * gap) / 2;
        for (let i = 0; i < 4; i++) {
          const x = x0 + i * (bw + gap), on = i === this.code.length;
          UI.fillRR(ctx, x, K.by - bh / 2, bw, bh, 10 * u, 'rgba(8,14,44,0.8)', on && Math.sin(t * 6) > 0 ? '#ffd36a' : 'rgba(170,200,255,0.4)', on ? 2 : 1);
          if (this.code[i]) UI.text(ctx, this.code[i], x + bw / 2, K.by + 2 * u, { size: 38 * u, weight: 900, align: 'center' });
        }
        if (this.msg) line(this.msg, K.by + bh / 2 + 30 * u, { x: K.bx, w: G.portrait ? W : K.x * 2, color: '#ffb0a0', weight: 800 });
      } else {
        UI.text(ctx, say('ROM ', 'ROOM ') + this.code, W / 2, H * 0.36, { size: 28 * u, weight: 900, align: 'center', spacing: 3, color: '#ffe6a8' });
        line(say('Kobler til verten ', 'Connecting to the host ') + '.'.repeat(1 + (Math.floor(t * 3) % 3)), H * 0.36 + 44 * u);
      }
      this.drawButtons(ctx);
    },
  }));

  // ---------- the campaign ----------
  G.scenes.camp = G.menuScene(Object.assign({}, common, {
    enter() { this.layout(); let k = 0; G.CAMP.list.forEach((d, i) => { if (G.CAMP.unlocked(i)) k = i; }); this.focus = k; },
    layout() {
      const u = G.u, W = G.W, H = G.H, list = G.CAMP.list, n = list.length;
      const cols = G.portrait ? 2 : W < 760 * u ? 3 : 3, rows = Math.ceil(n / cols);
      const top = G.safe.t + 66 * u, bot = H - G.safe.b - 12 * u, gap = 10 * u;
      const cw = Math.min(250 * u, (W - G.safe.l - G.safe.r - 30 * u - gap * (cols - 1)) / cols), ch = Math.min(110 * u, (bot - top - gap * (rows - 1)) / rows);
      const x0 = W / 2 - (cw * cols + gap * (cols - 1)) / 2;
      this.buttons = list.map((d, i) => {
        const open = G.CAMP.unlocked(i);
        return { x: x0 + (i % cols) * (cw + gap), y: top + Math.floor(i / cols) * (ch + gap), w: cw, h: ch, label: '', card: d, i, open, on: open,
          action: () => { if (open) G.setScene('play', { cfg: G.CAMP.cfg(i), mode: 'camp', camp: i }); else G.audio.sfx('back'); } };
      });
      this.buttons.push(backBtn(this));
    },
    render(ctx) {
      const u = G.u, W = G.W;
      this.backdrop(ctx, 0.5);
      title(ctx, say('FELTTOGET', 'THE CAMPAIGN'));
      UI.text(ctx, '★ ' + G.CAMP.total() + ' / ' + G.CAMP.list.length * 3, W - G.safe.r - 16 * u, G.safe.t + 34 * u, { size: 15 * u, weight: 900, align: 'right', color: '#ffd36a' });
      const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
      this.buttons.forEach((b, i) => { if (b.card) this.card(ctx, b, this.pressedBtn === b, kb && i === this.focus); else UI.button(ctx, b, this.pressedBtn === b, kb && i === this.focus); });
      const f = this.buttons[this.focus];
      if (kb && f && f.card) { const t = say(f.card.desc[0], f.card.desc[1]); UI.text(ctx, t, W / 2, G.H - G.safe.b - 8 * u, { size: UI.fitSize(ctx, t, 12 * u, W - 20 * u, 700), weight: 700, align: 'center', color: '#c8d4ff', base: 'bottom' }); }
    },
    card(ctx, b, pressed, focused) {
      const u = G.u, d = b.card, y = b.y + (pressed ? 2 : 0), st = G.CAMP.stars(b.i);
      UI.button(ctx, Object.assign({}, b, { label: ' ', y: b.y }), pressed, focused);
      const fs = Math.min(14 * u, b.h * 0.15);
      ctx.globalAlpha = b.open ? 1 : 0.45;
      if (b.i) UI.text(ctx, String(b.i), b.x + 12 * u, y + fs * 1.3, { size: fs * 1.4, weight: 900, color: '#ffd36a' });
      else UI.icon(ctx, 'target', b.x + 20 * u, y + fs * 1.3, fs * 0.75, '#ffd36a');
      const nm = say(d.name[0], d.name[1]);
      UI.text(ctx, nm, b.x + b.w / 2, y + b.h * 0.3, { size: UI.fitSize(ctx, nm, fs * 1.15, b.w - 70 * u, 900), weight: 900, align: 'center' });
      // who you meet
      const foes = d.teams.filter((t) => t.ctrl !== 'human');
      const line = foes.map((t) => (t.faction === 'dummy' ? say('BLINKER', 'TARGETS') : G.factionName(t.faction))).join(' + ');
      UI.text(ctx, line, b.x + b.w / 2, y + b.h * 0.52, { size: UI.fitSize(ctx, line, fs * 0.82, b.w - 16 * u, 800), weight: 800, align: 'center', color: '#b8c6ff' });
      const lv = foes.map((t) => t.level || 0).reduce((a, z) => Math.max(a, z), 0);
      if (d.teams.some((t) => t.ctrl === 'cpu')) UI.text(ctx, [say('LETT', 'EASY'), say('MIDDELS', 'MEDIUM'), say('VANSKELIG', 'HARD')][lv], b.x + b.w / 2, y + b.h * 0.68, { size: fs * 0.7, weight: 800, align: 'center', color: ['#a6efb8', '#ffe39a', '#ffb0a4'][lv], spacing: 1.5 });
      for (let i = 0; i < 3; i++) UI.icon(ctx, 'star', b.x + b.w / 2 + (i - 1) * 20 * u, y + b.h - 15 * u, 7.5 * u, i < st ? '#ffd34a' : 'rgba(255,255,255,0.18)');
      if (!b.open) UI.icon(ctx, 'lock', b.x + b.w - 16 * u, y + 16 * u, 8 * u, '#ffffff');
      ctx.globalAlpha = 1;
    },
    onBack() { G.setScene('title', {}); },
  }));

  // ---------- settings ----------
  const GUIDE = [['long', say('LANG', 'LONG')], ['short', say('KORT', 'SHORT')], ['off', say('AV', 'OFF')]];
  const QUAL = [['auto', 'AUTO'], ['high', say('HØY', 'HIGH')], ['medium', say('MIDDELS', 'MEDIUM')], ['low', say('LAV', 'LOW')]];
  const ON = say('PÅ', 'ON'), OFF = say('AV', 'OFF');
  const cyc = (list, v) => list[(list.findIndex((q) => q[0] === v) + 1) % list.length][0];
  const nm = (list, v) => (list.find((q) => q[0] === v) || list[0])[1];
  G.scenes.settings = G.menuScene(Object.assign({}, common, {
    enter() { this.taps = 0; this.confirm = 0; this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.settings;
      const rows = [
        [() => say('SIKTELINJE: ', 'AIM GUIDE: ') + nm(GUIDE, s.guide), 'target', () => { s.guide = cyc(GUIDE, s.guide); }],
        [() => say('MUSIKK: ', 'MUSIC: ') + s.music, 'music', () => { s.music = (s.music + 2) % 12; if (s.music > 10) s.music = 0; G.audio.applyVolumes(); }],
        [() => say('LYD: ', 'SOUND: ') + s.sfx, 'sound', () => { s.sfx = (s.sfx + 2) % 12; if (s.sfx > 10) s.sfx = 0; G.audio.applyVolumes(); G.audio.sfx('splat'); }],
        [() => say('GRAFIKK: ', 'GRAPHICS: ') + nm(QUAL, s.quality), 'gear', () => { s.quality = cyc(QUAL, s.quality); G.applyQuality(true); }],
        [() => say('VIBRASJON: ', 'VIBRATION: ') + (s.haptics ? ON : OFF), 'radio', () => { s.haptics = !s.haptics; G.vibrate(30); }],
        [() => say('FULLSKJERM: ', 'FULL SCREEN: ') + (s.fullscreen ? ON : OFF), 'continue', () => { s.fullscreen = !s.fullscreen; }],
        [() => (this.confirm ? say('TRYKK IGJEN FOR Å SLETTE', 'TAP AGAIN TO ERASE') : say('NULLSTILL FELTTOGET', 'RESET THE CAMPAIGN')), 'restart', () => {
          if (!this.confirm) { this.confirm = 1; return; }
          this.confirm = 0; G.store.del('camp'); G.store.del('battle'); G.store.del('gold'); G.audio.sfx('back');
        }],
      ];
      const two = !G.portrait && W > 640 * u;
      const n = two ? Math.ceil(rows.length / 2) : rows.length, top = G.safe.t + 72 * u;
      const bw = two ? Math.min(300 * u, (W - 70 * u) / 2) : Math.min(W - 40 * u, 340 * u), bh = Math.min(48 * u, (H - G.safe.t - G.safe.b - 140 * u) / n - 9 * u);
      this.buttons = rows.map((r, i) => {
        const c = two ? Math.floor(i / n) : 0, k = two ? i % n : i;
        return { x: two ? W / 2 - bw - 6 * u + c * (bw + 12 * u) : W / 2 - bw / 2, y: top + k * (bh + 9 * u), w: bw, h: bh, label: r[0], icon: r[1], action: () => { if (r[1] !== 'restart') this.confirm = 0; r[2](); G.saveSettings(); const f = this.focus; this.layout(); this.focus = f; }, fs: 14 * u };
      });
      this.buttons.forEach((b) => { b.mates = this.buttons; });
      this.buttons.push(backBtn(this));
    },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H;
      this.backdrop(ctx, 0.55);
      title(ctx, say('INNSTILLINGER', 'SETTINGS'));
      this.drawButtons(ctx);
      const info = { long: say('Lang: prikkene viser hele kastet, uten vinden.', 'Long: the dots show the whole throw, without the wind.'),
        short: say('Kort: bare starten av kastet – som i gamle dager.', 'Short: only the start of the throw – the old-school way.'),
        off: say('Av: bare øyemål. For ekte snøballkrigere.', 'Off: by eye alone. For real snowball warriors.') }[G.settings.guide];
      UI.text(ctx, info, W / 2, H - G.safe.b - 40 * u, { size: UI.fitSize(ctx, info, 12.5 * u, W - 24 * u, 700), weight: 700, align: 'center', color: '#c8d4ff' });
      this.verR = { x: W / 2 - 60 * u, y: H - G.safe.b - 26 * u, w: 120 * u, h: 26 * u };
      UI.text(ctx, say('versjon ', 'version ') + G.VERSION, W / 2, H - G.safe.b - 14 * u, { size: 11 * u, weight: 600, align: 'center', color: '#8a96c0' });
    },
    onPointerDown(ptr) {
      if (this.verR && UI.inRect(this.verR, ptr.x, ptr.y)) { if (++this.taps >= 5) { this.taps = 0; G.settings.fps = !G.settings.fps; G.saveSettings(); } return; }
      this.menuDown(ptr);
    },
    onBack() { G.setScene('title', {}); },
  }));

  // ---------- help ----------
  G.scenes.help = G.menuScene(Object.assign({}, common, {
    // page 0..nRules-1: the rules (more than one page only on a small screen), page nRules: the arsenal
    enter() { this.page = 0; this.nRules = 1; this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H;
      const nb = { x: W - G.safe.r - 12 * u - 150 * u, y: G.safe.t + 12 * u, w: 150 * u, h: 44 * u, label: () => (this.page >= this.nRules ? say('SLIK SPILLER DU', 'HOW TO PLAY') : this.page < this.nRules - 1 ? say('MER  ›', 'MORE  ›') : say('KASTESAKENE', 'THE ARSENAL')), action: () => { this.page = (this.page + 1) % (this.nRules + 1); }, fs: 13 * u };
      // up in the corner there is not room beside the title when the screen stands up: then it goes at the bottom
      this.navLow = W < 900 * u;
      if (this.navLow) { nb.w = Math.min(W - 40 * u, 260 * u); nb.x = W / 2 - nb.w / 2; nb.y = H - G.safe.b - 12 * u - nb.h; }
      this.buttons = [backBtn(this), nb];
    },
    lines() {
      const touch = G.input.touchSeen;
      return KAL.en ? [
        'Teams take turns. On your turn one of your fighters may walk, jump and throw ONE thing. Then it is the next team\'s turn.',
        touch ? 'Throw: put a finger anywhere on the screen and pull back, like a slingshot. The further you pull, the harder the throw. Let go to throw. Pull back to the start to cancel.'
          : 'Throw: ↑/↓ aim, hold Space and let go (the longer you hold, the harder). The mouse works like a slingshot: drag and release.',
        touch ? 'Walk with the arrows at the bottom left. Tap the jump button to jump forward; hold it for a high back flip.' : '←/→ walk, Enter jumps forward, Backspace does a high back flip. Tab, Q/E or 1–8 picks what to throw.',
        'The dots show the throw without the wind. The wind (top) changes every turn and pulls more on a light snowball than on a heavy iceball.',
        'A team is out when all its fighters are out of strength, in the fjord or outside the field. The last team standing wins.',
        'Loose snow slides and falls. An avalanche or a big hit can bury fighters: they dig themselves out on their turn, but it is cold (−8).',
        'Presents float down on parachutes: green heals (+25), red holds something to throw. Walk into them. They break if something blows up next to them.',
        'After a number of rounds a blizzard comes: snow falls over the whole field every turn, the wind gets stronger and the sea rises.',
        touch ? 'Two fingers move and zoom the view. The eye button shows the whole field. The pause button: pass the turn, give up, sound.' : 'Two fingers or the mouse wheel zoom, O shows the whole field, Esc pauses. Gamepad: left stick walks, right stick aims, RT throws, A/B jump, LB/RB pick.',
        'Something is up there in the sky. They say no-one has ever hit it.',
      ] : [
        'Lagene bytter på. På din tur kan én av dine gå, hoppe og kaste ÉN ting. Så er det neste lags tur.',
        touch ? 'Kast: sett en finger hvor som helst på skjermen og dra bakover, som en sprettert. Jo lenger du drar, jo hardere kast. Slipp for å kaste. Dra tilbake til start for å avbryte.'
          : 'Kast: ↑/↓ sikter, hold mellomrom og slipp (jo lenger du holder, jo hardere). Musa virker som en sprettert: dra og slipp.',
        touch ? 'Gå med pilene nede til venstre. Trykk på hoppeknappen for å hoppe fram; hold den for en høy baklengs salto.' : '←/→ går, Enter hopper fram, Backspace tar en høy baklengs salto. Tab, Q/E eller 1–8 velger hva du kaster.',
        'Prikkene viser kastet uten vind. Vinden (øverst) skifter hver tur og tar mer i en lett snøball enn i en tung iskule.',
        'Et lag er ute når alle er tomme for krefter, i fjorden eller utenfor slagmarken. Laget som står igjen, vinner.',
        'Løs snø sklir og raser. En lavine eller et stort smell kan begrave noen: de graver seg ut på sin tur, men det er kaldt (−8).',
        'Pakker daler ned i fallskjerm: grønne gir krefter (+25), røde har noe å kaste i seg. Gå bort i dem. De knuses om noe smeller ved siden av.',
        'Etter et visst antall runder kommer snøstormen: det snør over hele slagmarken hver tur, vinden blir sterkere og sjøen stiger.',
        touch ? 'To fingre flytter og zoomer. Øyeknappen viser hele slagmarken. Pauseknappen: stå over turen, gi opp, lyd.' : 'To fingre eller musehjulet zoomer, O viser hele slagmarken, Esc gir pause. Spillkontroll: venstre spak går, høyre sikter, RT kaster, A/B hopper, LB/RB velger.',
        'Det er noe der oppe på himmelen. Det sies at ingen har truffet den.',
      ];
    },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H;
      this.backdrop(ctx, 0.62);
      const arsenal = this.page >= this.nRules;
      title(ctx, arsenal ? say('KASTESAKENE', 'THE ARSENAL') : say('SLIK SPILLER DU', 'HOW TO PLAY'));
      const pw = Math.min(W - 24 * u, (W > H ? 900 : 680) * u), x0 = W / 2 - pw / 2;
      let y = G.safe.t + 70 * u;
      const room = H - G.safe.b - y - 14 * u - (this.navLow ? 62 * u : 0);
      if (!arsenal) {
        // as large as fits, but never smaller than 12 px: then the rules go over more pages
        const fs0 = Math.min(15 * u, 14 + (u - 1) * 6), lines = this.lines();
        const height = (wr, f) => wr.reduce((s, w) => s + w.length * f * 1.3 + f * 0.5, 0);
        let f2 = fs0, wr = lines.map((l) => UI.wrap(ctx, l, pw - 46 * u, f2, 700));
        const k = Math.min(1, (room - 26 * u) / height(wr, f2));
        if (k < 1) { f2 = Math.max(Math.min(12, fs0), fs0 * k); wr = lines.map((l) => UI.wrap(ctx, l, pw - 46 * u, f2, 700)); }
        const pack = (lim) => {
          const pg = [[]];
          let hh = 0;
          for (const w of wr) {
            const h1 = w.length * f2 * 1.3 + f2 * 0.5;
            if (hh + h1 > lim && pg[pg.length - 1].length) { pg.push([]); hh = 0; }
            pg[pg.length - 1].push(w); hh += h1;
          }
          return pg;
        };
        const most = room - 26 * u;
        let pages = pack(most);
        // the same amount on every page
        if (pages.length > 1) {
          const n = pages.length;
          for (let lim = height(wr, f2) / n; lim < most; lim *= 1.04) { const pg = pack(lim); if (pg.length <= n) { pages = pg; break; } }
        }
        if (this.nRules !== pages.length) { this.nRules = pages.length; this.page = Math.min(this.page, this.nRules - 1); }
        const wr2 = pages[Math.min(this.page, pages.length - 1)];
        UI.panel(ctx, x0, y - 8 * u, pw, height(wr2, f2) + 22 * u, 16 * u, 0.6);
        y += 10 * u;
        for (const wl of wr2) {
          ctx.fillStyle = '#9fd0ff'; ctx.beginPath(); ctx.arc(x0 + 20 * u, y, 3 * u, 0, Math.PI * 2); ctx.fill();
          for (const l of wl) { UI.text(ctx, l, x0 + 32 * u, y, { size: f2, weight: 700, color: '#eef2ff' }); y += f2 * 1.3; }
          y += f2 * 0.5;
        }
      } else {
        const list = G.WEAPONS.filter((w) => !w.secret || G.store.get('gold', false));
        const two = W > 760 * u && !G.portrait;
        const per = two ? Math.ceil(list.length / 2) : list.length;
        const rh = Math.min(62 * u, room / per), cw = two ? pw / 2 : pw;
        UI.panel(ctx, x0, y - 8 * u, pw, rh * per + 16 * u, 16 * u, 0.6);
        list.forEach((w, i) => {
          const cx = x0 + (two ? Math.floor(i / per) * cw : 0), cy = y + (i % per) * rh;
          G.art.weaponIcon(ctx, w.id, cx + 30 * u, cy + rh / 2, Math.min(40 * u, rh * 0.8));
          const a = w.ammo < 0 ? '∞' : '×' + (w.secret ? 1 : w.ammo);
          UI.text(ctx, G.weaponName(w.id) + '  ' + a, cx + 60 * u, cy + rh * 0.34, { size: Math.min(15 * u, rh * 0.28), weight: 900, color: '#ffe39a' });
          const t = say(w.tip[0], w.tip[1]);
          UI.text(ctx, t, cx + 60 * u, cy + rh * 0.68, { size: UI.fitSize(ctx, t, Math.min(13 * u, rh * 0.24), cw - 70 * u, 700), weight: 700, color: '#eef2ff' });
        });
      }
      this.drawButtons(ctx);
    },
    onBack() { G.setScene('title', {}); },
  }));
})();
