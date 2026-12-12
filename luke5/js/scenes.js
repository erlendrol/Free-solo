'use strict';
/* Scenes: title (an event demo plays behind the logo), setup (four seats: player or CPU rival, level,
   championship or one event), the event flow (intro card with a live demo and a finger, the player's run,
   CPU jumps to watch, the result card), the results board, the medal table, the podium ceremony,
   records and settings. Plus a tool scene 'view' for screenshots. */
(function () {
  const G = window.G;
  const UI = () => G.ui;
  const TAU = Math.PI * 2;

  // ---------- the attract loop: event demos behind the menus ----------
  const Attract = (G.attract = {
    run: null, i: 0, t: 0,
    order: ['hopp', 'slalam', 'skoyter', 'skiskyting'],
    make() {
      const avail = this.order.filter((id) => ({ hopp: G.HoppRun, skoyter: G.SkateRun, skiskyting: G.BiathlonRun, slalam: G.SlalomRun })[id]);
      const id = avail[this.i % avail.length];
      this.i++;
      const seat = Math.floor(Math.random() * 4), seed = (Math.random() * 1e6) | 0;
      if (id === 'hopp') return new G.HoppRun({ seat, demo: true, attract: true, level: 2, seed });
      if (id === 'skoyter') return new G.SkateRun({ seats: [seat, (seat + 1) % 4], humans: [false, false], demo: true, attract: true, level: 2, seed });
      if (id === 'skiskyting') return new G.BiathlonRun({ seat, demo: true, attract: true, level: 2, seed });
      return new G.SlalomRun({ seat, demo: true, attract: true, level: 2, seed, course: G.makeSlalomCourse(seed) });
    },
    ensure() { if (!this.run) { this.run = this.make(); this.t = 0; } },
    update(dt) {
      this.ensure();
      this.t += dt;
      G.art.aurora.update(dt);
      this.run.update(dt);
      if (this.run.done || this.t > (this.run.attractLen || 14)) { this.run = this.make(); this.t = 0; }
    },
    draw(ctx) { this.ensure(); this.run.render(ctx, { attract: true }); },
  });
  function backdrop(ctx, dim) { Attract.draw(ctx); UI().dim(ctx, dim == null ? 0.45 : dim); }
  function backButton(scene, to, label) {
    const u = G.u, s = G.safe;
    return { x: s.l + 12 * u, y: s.t + 12 * u, w: 124 * u, h: 44 * u, label: label || 'TILBAKE', icon: 'back', sfx: 'back', action: () => (typeof to === 'function' ? to() : G.setScene(to || scene.backTo || 'title')) };
  }
  function header(ctx, text, y) {
    // centred when it fits between the back button and the right edge, else in the space right of the button
    const u = G.u, W = G.W, left = G.safe.l + 146 * u, right = W - G.safe.r - 10 * u;
    const size0 = 26 * u, tw = UI().measure(ctx, text, size0, 900) + text.length * 3;
    if (tw <= W - 2 * left) { UI().text(ctx, text, W / 2, y, { size: size0, weight: 900, align: 'center', spacing: 3 }); return; }
    const avail = right - left, size = UI().fitSize(ctx, text, size0, avail - text.length * 2, 900);
    UI().text(ctx, text, left + avail / 2, y, { size, weight: 900, align: 'center', spacing: 2 });
  }
  const simple = (o) => G.menuScene(Object.assign({
    onPointerDown(ptr) { this.menuDown(ptr); },
    onPointerUp(ptr, c) { this.menuUp(ptr, c); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'Backspace')) { G.audio.sfx('back'); G.setScene(this.backTo || 'title'); return; } this.menuKey(code, down); },
    onBack() { G.setScene(this.backTo || 'title'); },
    onResize() { this.layout(); },
    update(dt) { Attract.update(dt); G.audio.crowd(0.18); },
  }, o));
  // medal disc (cached)
  function medalPic(n, r) {
    return G.art.prop('medal|' + n + '|' + Math.round(r * 4), r * 2 + 2, r * 2 + 2, (x, w) => {
      const cols = [null, ['#fff3b0', '#e8b830', '#8a6210'], ['#ffffff', '#c8ccd8', '#6a7080'], ['#ffd8b0', '#c8783a', '#6a3a14']][n];
      const g = x.createRadialGradient(w * 0.4, w * 0.35, r * 0.1, w / 2, w / 2, r);
      g.addColorStop(0, cols[0]); g.addColorStop(0.6, cols[1]); g.addColorStop(1, cols[2]);
      x.beginPath(); x.arc(w / 2, w / 2, r, 0, TAU); x.fillStyle = g; x.fill();
      x.lineWidth = Math.max(1, r * 0.12); x.strokeStyle = cols[2]; x.stroke();
      x.fillStyle = cols[2]; x.font = `900 ${r * 1.1}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), w / 2, w / 2 + r * 0.06);
    });
  }
  G.medalPic = medalPic;
  // a competitor's name tag: colour chip + name (+ town for CPU)
  function nameTag(ctx, c, seat, x, y, size, o) {
    o = o || {};
    const C = c.comp[seat], S = G.SEATS[seat], u = G.u;
    G.ui.fillRR(ctx, x, y - size * 0.45, size * 0.9, size * 0.9, size * 0.2, S.col);
    if (!C.human) { G.ui.icon(ctx, 'cpu', x + size * 0.45, y, size * 0.28, '#ffffff'); }
    else G.ui.icon(ctx, 'user', x + size * 0.45, y, size * 0.3, '#ffffff');
    const name = C.human ? C.name : C.name;
    UI().text(ctx, name, x + size * 1.25, y + 1, { size, weight: 900, color: o.color || S.light, sd: 1 });
    if (!C.human && C.town && o.town !== false) {
      const w = UI().measure(ctx, name, size, 900);
      UI().text(ctx, C.town, x + size * 1.25 + w + 8 * u, y + 2, { size: size * 0.7, weight: 700, color: '#a8b4e0', shadow: false });
    }
  }
  G.nameTag = nameTag;

  // ================= TITLE =================
  G.scenes.title = G.menuScene({
    enter() {
      Attract.ensure();
      G.audio.ensureSong(G.music.title);
      G.audio.quiet();
      G.wakeLock.release();
      this.saved = G.savedChamp();
      this.layout();
    },
    onResize() { this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const items = [
        { label: 'ENKELTØVELSE', icon: 'flag', action: () => G.setScene('setup', { mode: 'single' }) },
        { label: 'REKORDER', icon: 'trophy', action: () => G.setScene('records') },
        { label: 'INNSTILLINGER', icon: 'gear', action: () => G.setScene('settings') },
        { label: 'KALENDER', icon: 'cal', action: () => G.toCalendar() },
      ];
      const buttons = [];
      const n = items.length, gap = 10 * u;
      const bw = Math.min(150 * u, (W - s.l - s.r - 32 * u - gap * (n - 1)) / n), bh = 62 * u;
      const x0 = (W - (bw * n + gap * (n - 1))) / 2, y0 = H - s.b - 14 * u - bh;
      items.forEach((it, i) => buttons.push(Object.assign({ x: x0 + i * (bw + gap), y: y0, w: bw, h: bh, stack: true }, it)));
      // the big buttons: championship (and continue)
      const pw = Math.min(330 * u, W - 40 * u), ph = 58 * u;
      let py = y0 - ph - 18 * u;
      if (this.saved) {
        const c = this.saved, ev = G.eventById(c.event);
        buttons.unshift({ x: (W - pw) / 2, y: py - ph - 10 * u, w: pw, h: ph, primary: true, big: true, label: 'FORTSETT' + (ev ? ' · ' + ev.name : ''), icon: 'play', action: () => { G.champ = this.saved; G.setScene('event'); } });
        buttons.splice(1, 0, { x: (W - pw * 0.8) / 2, y: py, w: pw * 0.8, h: ph * 0.8, label: 'NYTT MESTERSKAP', icon: 'restart', action: () => G.setScene('setup', { mode: 'champ' }) });
      } else {
        buttons.unshift({ x: (W - pw) / 2, y: py, w: pw, h: ph, primary: true, big: true, label: 'MESTERSKAP', icon: 'medal', action: () => G.setScene('setup', { mode: 'champ' }) });
      }
      if (G.installPrompt && !G.isStandalone()) {
        const iw = 120 * u, ih = 36 * u;
        buttons.push({ x: W - s.r - iw - 12 * u, y: s.t + 12 * u, w: iw, h: ih, label: 'INSTALLER', fs: 13 * u, action: () => G.promptInstall() });
      }
      this.buttons = buttons;
      this.topY = buttons[0].y;
      if (this.focus >= buttons.length) this.focus = 0;
    },
    onPointerDown(ptr) { this.menuDown(ptr); },
    onPointerUp(ptr, cancel) { this.menuUp(ptr, cancel); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'Backspace')) { G.toCalendar(); return; } this.menuKey(code, down); },
    onBack() { G.toCalendar(); },
    update(dt) { Attract.update(dt); G.audio.crowd(0.15); },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, t = G.sceneTime;
      backdrop(ctx, 0.28);
      // a soft dark band behind the logo
      const ly = Math.max(s.t + 60 * u, Math.min(H * 0.24, this.topY * 0.42));
      const size = Math.min(W * (G.portrait ? 0.105 : 0.085), H * 0.13, 92 * u);
      UI().logo(ctx, W / 2, ly, size, t);
      const tag = 'Vinterstevne i Frostheim · 1–4 spillere';
      UI().text(ctx, tag, W / 2, ly + size * 0.95, { size: Math.min(17 * u, W / 26), weight: 800, align: 'center', color: '#ffe8c0', spacing: 1.5 });
      // event icons in a row
      const n = G.EVENTS.length, iw = Math.min(54 * u, W / 9), ix0 = W / 2 - (n - 1) * iw * 0.7;
      G.EVENTS.forEach((e, i) => {
        const cx = ix0 + i * iw * 1.4, cy = ly + size * 0.95 + 36 * u;
        if (cy + iw * 0.5 > this.topY - 6 * u) return;
        G.ui.fillRR(ctx, cx - iw * 0.45, cy - iw * 0.45, iw * 0.9, iw * 0.9, iw * 0.25, 'rgba(8,14,44,0.6)');
        G.ui.icon(ctx, e.icon, cx, cy, iw * 0.28, '#e8f0ff');
      });
      this.drawButtons(ctx);
      UI().text(ctx, 'v' + G.VERSION, W - s.r - 10 * u, H - s.b - 8 * u, { size: 11 * u, weight: 700, align: 'right', color: 'rgba(200,210,255,0.5)', shadow: false });
    },
  });

  // ================= SETUP =================
  G.scenes.setup = simple({
    backTo: 'title',
    enter(p) {
      this.mode = p.mode === 'single' ? 'single' : 'champ';
      const s = G.store.get('setup', null);
      this.humans = s && Array.isArray(s.humans) && s.humans.length === 4 ? s.humans.map((v) => !!v) : [true, false, false, false];
      if (!this.humans.some((v) => v)) this.humans[0] = true;
      this.level = s && [0, 1, 2].includes(s.level) ? s.level : 1;
      this.ev = s && G.eventById(s.ev) ? s.ev : 'hopp';
      this.seed = (Math.random() * 1e9) >>> 0;
      this.layout();
    },
    save() { G.store.set('setup', { humans: this.humans, level: this.level, ev: this.ev }); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const comp = G.makeCompetitors(this.humans, this.seed);
      this.comp = comp;
      const buttons = [backButton(this, 'title')];
      const top = s.t + 70 * u, bottom = H - s.b - 12 * u;
      // the start button and the options under the cards
      const sbw = Math.min(H < 520 && !G.portrait ? 200 * u : 280 * u, W - 40 * u), sbh = 54 * u;
      const start = { x: W - s.r - sbw - 16 * u, y: bottom - sbh, w: sbw, h: sbh, primary: true, big: true, label: this.mode === 'champ' ? 'TIL START!' : 'START', icon: 'play', action: () => this.go() };
      if (G.portrait) start.x = (W - sbw) / 2;
      // level
      const lw = Math.min(118 * u, (W - 40 * u) / 3.3), lh = 42 * u;
      const optsY = G.portrait ? start.y - lh - 14 * u - (this.mode === 'single' ? 56 * u : 0) : start.y + (sbh - lh) / 2;
      const lx0 = G.portrait ? (W - lw * 3 - 16 * u) / 2 : s.l + 16 * u;
      G.LEVELS.forEach((L, i) => buttons.push({ x: lx0 + i * (lw + 8 * u), y: optsY, w: lw, h: lh, label: L, on: this.level === i, fs: 14 * u, sel: true, action: () => { this.level = i; this.save(); this.layout(); } }));
      // event picker (single)
      if (this.mode === 'single') {
        const ew = Math.min(H < 520 && !G.portrait ? 54 * u : 66 * u, (W - 40 * u) / 4.5), eh = H < 520 && !G.portrait ? 44 * u : 52 * u;
        const ex0 = G.portrait ? (W - ew * 4 - 24 * u) / 2 : lx0 + lw * 3 + 32 * u, ey = G.portrait ? optsY + lh + 26 * u : optsY - (eh - lh) / 2;
        if (!G.portrait && ex0 + ew * 4 + 24 * u > start.x - 8 * u) {
          // not enough room beside the start button: put the events above the levels
          const ey2 = optsY - eh - 28 * u;
          G.EVENTS.forEach((e, i) => buttons.push({ x: lx0 + i * (ew + 8 * u), y: ey2, w: ew, h: eh, icon: e.icon, on: this.ev === e.id, sel: true, evid: e.id, action: () => { this.ev = e.id; this.save(); this.layout(); } }));
          this.cardsBottom = ey2 - 12 * u;
        } else {
          G.EVENTS.forEach((e, i) => buttons.push({ x: ex0 + i * (ew + 8 * u), y: ey, w: ew, h: eh, icon: e.icon, on: this.ev === e.id, sel: true, evid: e.id, action: () => { this.ev = e.id; this.save(); this.layout(); } }));
          this.cardsBottom = (G.portrait ? optsY : Math.min(optsY, ey)) - 14 * u;
        }
      } else this.cardsBottom = (G.portrait ? optsY : optsY) - 14 * u;
      buttons.push(start);
      // seat cards
      const cols = G.portrait ? 2 : 4, rows = G.portrait ? 2 : 1, gap = 12 * u;
      const cw = Math.min(250 * u, (W - s.l - s.r - 32 * u - gap * (cols - 1)) / cols);
      const ch = Math.min(260 * u, (this.cardsBottom - top - gap * (rows - 1)) / rows);
      const cx0 = (W - (cw * cols + gap * (cols - 1))) / 2;
      this.cards = [0, 1, 2, 3].map((seat) => ({ seat, x: cx0 + (seat % cols) * (cw + gap), y: top + Math.floor(seat / cols) * (ch + gap), w: cw, h: ch }));
      for (const cd of this.cards) {
        buttons.push({ x: cd.x + 10 * u, y: cd.y + cd.h - 46 * u, w: cd.w - 20 * u, h: 38 * u, label: () => (this.humans[cd.seat] ? 'SPILLER' : 'CPU'), icon: this.humans[cd.seat] ? 'user' : 'cpu', fs: 14 * u, seat: cd.seat, action: () => this.toggle(cd.seat) });
      }
      this.buttons = buttons;
      if (this.focus >= buttons.length) this.focus = 0;
    },
    toggle(seat) {
      const h = this.humans.slice();
      h[seat] = !h[seat];
      if (!h.some((v) => v)) return;
      this.humans = h; this.save(); this.layout();
    },
    onPointerDown(ptr) {
      if (this.menuDown(ptr)) return;
      const cd = (this.cards || []).find((c) => UI().inRect(c, ptr.x, ptr.y));
      if (cd) ptr.card = cd.seat;
    },
    onPointerUp(ptr, cancel) {
      if (ptr.card != null && !cancel) { G.audio.sfx('select'); this.toggle(ptr.card); return; }
      this.menuUp(ptr, cancel);
    },
    go() {
      this.save();
      const c = new G.Champ({ mode: this.mode, level: this.level, humans: this.humans, seed: this.seed, events: this.mode === 'single' ? [this.ev] : null, comp: this.comp });
      G.champ = c;
      G.saveChamp(c);
      G.setScene('event', { first: true });
    },
    render(ctx) {
      const u = G.u, W = G.W, t = G.sceneTime;
      backdrop(ctx, 0.55);
      header(ctx, this.mode === 'champ' ? 'MESTERSKAP' : 'ENKELTØVELSE', G.safe.t + 34 * u);
      for (const cd of this.cards) {
        const S = G.SEATS[cd.seat], C = this.comp[cd.seat], hum = this.humans[cd.seat];
        UI().panel(ctx, cd.x, cd.y, cd.w, cd.h, 14 * u, hum ? 0.82 : 0.6);
        G.ui.fillRR(ctx, cd.x, cd.y, cd.w, 8 * u, 4 * u, S.col);
        // the athlete, waving when a player
        const ppm = Math.min(cd.h * 0.3, cd.w * 0.42);
        const P = hum ? G.poses.skate(((t * 0.6) % 1), false) : G.poses.skate(0.25, true);
        const e = G.fig.side(P, G.lookOf(cd.seat, 'skate', cd.seat + 1), ppm);
        G.fig.draw(ctx, e, cd.x + cd.w * 0.42, cd.y + cd.h * 0.5 - ppm * 0.05);
        // name, town, pennant
        UI().text(ctx, C.name, cd.x + cd.w / 2, cd.y + 26 * u, { size: UI().fitSize(ctx, C.name, 20 * u, cd.w - 20 * u, 900), weight: 900, align: 'center', color: S.light });
        const sub = hum ? 'SPILLER ' + (this.humans.slice(0, cd.seat + 1).filter((v) => v).length) : C.town;
        UI().text(ctx, sub, cd.x + cd.w / 2, cd.y + 48 * u, { size: 12 * u, weight: 800, align: 'center', color: '#c8d4ff', shadow: false });
        if (!hum) G.art.flag(ctx, C.flag, cd.x + cd.w - 34 * u, cd.y + cd.h * 0.5, 34 * u, 24 * u, t, cd.seat);
        else G.art.flag(ctx, C.flag, cd.x + cd.w - 34 * u, cd.y + cd.h * 0.5, 34 * u, 24 * u, t, cd.seat);
      }
      // labels for the options
      const lv = this.buttons.find((b) => b.sel && G.LEVELS.includes(b.label));
      if (lv) UI().text(ctx, 'CPU-NIVÅ', lv.x, lv.y - 9 * u, { size: 11 * u, weight: 800, color: '#a8b4e0', shadow: false });
      const ev = this.buttons.find((b) => b.evid);
      if (ev) UI().text(ctx, 'ØVELSE: ' + G.eventById(this.ev).name, ev.x, ev.y - 9 * u, { size: 11 * u, weight: 800, color: '#a8b4e0', shadow: false });
      this.drawButtons(ctx);
    },
  });

  // ================= THE EVENT =================
  // states: intro (card + demo), play (a player), cpu (watching a CPU jump), after (result card), pause overlay
  const PLAY_KEYS = { a: ['KeyA', 'KeyZ', 'ArrowLeft', 'GpL'], b: ['KeyD', 'KeyX', 'ArrowRight', 'GpR'], hold: ['Space', 'ArrowUp', 'KeyW', 'Enter', 'NumpadEnter', 'GpA'] };
  G.PLAY_KEYS = PLAY_KEYS;
  G.scenes.event = G.menuScene({
    enter(p) {
      this.c = G.champ;
      if (!this.c) { G.setScene('title'); return; }
      this.ev = this.c.event;
      if (!this.ev) { G.setScene('medals'); return; }
      this.ad = G.EV[this.ev];
      this.c.beginEvent();
      this.tickers = [];
      this.paused = false;
      G.audio.playSong(G.music.fanfare);
      this.fresh = true;
      this.toNext();
    },
    exit() { G.wakeLock.release(); G.audio.quiet(); },
    toNext() {
      const c = this.c, ad = this.ad;
      for (;;) {
        const turn = ad.next(c);
        if (!turn) {
          const list = c.finishEvent();
          G.saveChamp(c);
          G.totals.add('events');
          G.setScene('results', { ev: this.ev, list });
          return;
        }
        if (turn.kind === 'cpusim') {
          const res = ad.simulate(c, turn);
          for (const o of ad.recordSim(c, turn, res)) this.tickers.push(o);
          G.saveChamp(c);
          continue;
        }
        this.turn = turn;
        break;
      }
      this.state = 'intro';
      this.stateT = 0;
      this.run = null;
      this.demo = ad.makeRun(c, this.turn, true);
      this.demo.hideHud = true;
      this.demoT = 0;
      if (this.turn.kind === 'cpuwatch') { this.startRun(); return; }
      this.layout();
    },
    startRun() {
      this.run = this.ad.makeRun(this.c, this.turn, false);
      this.state = this.turn.kind === 'cpuwatch' ? 'cpu' : 'play';
      this.stateT = 0;
      this.demo = null;
      this.tickers = this.state === 'cpu' ? this.tickers : [];
      if (this.state === 'play') G.wakeLock.acquire();
      G.audio.fadeOutSong(1.2);
      this.layout();
    },
    finishTurn() {
      const c = this.c, out = this.ad.record(c, this.turn, this.run);
      const list = Array.isArray(out) ? out : [out];
      // records (players only)
      for (const o of list) {
        const C = c.comp[o.seat];
        o.place = 0;
        if (C.human) {
          const v = this.ev === 'hopp' ? o.rec : (c.partial.done[o.seat] || {}).value;
          if (v != null && !(c.partial.done[o.seat] && c.partial.done[o.seat].dnf)) o.place = G.records.add(this.ev, v, C.name, c.level);
          if (o.place === 1) { G.audio.sfx('record'); o.newRecord = true; }
        }
      }
      G.saveChamp(c);
      this.after = list;
      this.run.hideHud = true;
      this.state = 'after';
      this.stateT = 0;
      G.wakeLock.release();
      if (list.some((o) => c.comp[o.seat].human)) G.audio.playSong(G.music.medal);
      this.layout();
    },
    onResize() { this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const pb = { x: W - s.r - 56 * u, y: s.t + 10 * u, w: 46 * u, h: 46 * u, icon: 'pause', sfx: 'blip', action: () => this.pause() };
      if (this.paused) {
        const bw = Math.min(300 * u, W - 40 * u), bh = 50 * u, gap = 12 * u;
        const items = [
          { label: 'FORTSETT', icon: 'play', primary: true, action: () => this.resume() },
          this.state === 'play' ? { label: 'START PÅ NYTT', icon: 'restart', action: () => { this.paused = false; this.startRun(); } } : null,
          { label: () => 'MUSIKK: ' + (G.settings.music ? 'PÅ' : 'AV'), icon: 'music', action: () => { G.settings.music = !G.settings.music; G.saveSettings(); G.audio.applyVolumes(); } },
          { label: 'TIL MENYEN', icon: 'back', sfx: 'back', action: () => { this.paused = false; G.saveChamp(this.c); G.setScene('title'); } },
        ].filter(Boolean);
        const y0 = (H - items.length * (bh + gap)) / 2 + 20 * u;
        this.buttons = items.map((it, i) => Object.assign({ x: (W - bw) / 2, y: y0 + i * (bh + gap), w: bw, h: bh }, it));
        return;
      }
      if (this.state === 'intro') {
        const bw = Math.min(260 * u, W * 0.6), bh = 58 * u;
        this.startBtn = { x: (W - bw) / 2, y: H - s.b - bh - 14 * u, w: bw, h: bh, primary: true, big: true, label: 'START', icon: 'play', action: () => this.startRun() };
        if (!G.portrait) this.startBtn.x = W - s.r - bw - 18 * u;
        this.buttons = [this.startBtn, Object.assign({}, pb, { icon: 'list', action: () => this.pause() })];
      } else if (this.state === 'after') {
        const bw = Math.min(260 * u, W * 0.6), bh = 54 * u;
        this.buttons = [{ x: (W - bw) / 2, y: H - s.b - bh - 14 * u, w: bw, h: bh, primary: true, big: true, label: 'VIDERE', icon: 'play', action: () => this.toNext() }];
      } else if (this.state === 'cpu') {
        const bw = 130 * u, bh = 46 * u;
        this.buttons = [{ x: W - s.r - bw - 12 * u, y: H - s.b - bh - 12 * u, w: bw, h: bh, label: 'SPOL', icon: 'ff', action: () => this.skipCpu() }, pb];
      } else this.buttons = [pb];
    },
    skipCpu() {
      if (!this.run) return;
      const r = this.run;
      let n = 0;
      while (!r.done && n < 60 * 60) { r.update(1 / 30); n++; }
    },
    pause() { if (this.paused) return; this.paused = true; G.input.releaseAll(); if (this.run && this.run.release) this.run.releaseAll && this.run.releaseAll(); G.audio.quiet(); this.layout(); },
    resume() { this.paused = false; this.layout(); },
    onHide() { if (this.state === 'play' || this.state === 'cpu') this.pause(); },
    onBack() { if (this.paused) this.resume(); else this.pause(); },
    onPointerDown(ptr) {
      if (this.paused || this.state === 'after' || this.state === 'intro' || this.state === 'cpu') {
        if (this.menuDown(ptr)) { ptr.menu = true; return; }
        if (this.state === 'after' && this.stateT > 0.6 && !this.paused) { ptr.next = true; }
        return;
      }
      if (this.menuDown(ptr)) { ptr.menu = true; return; }
      if (this.run && this.run.down) this.run.down(ptr);
    },
    onPointerMove(ptr) { if (!ptr.menu && this.run && this.run.move && this.state === 'play' && !this.paused) this.run.move(ptr); },
    onPointerUp(ptr, cancel) {
      if (ptr.menu) { this.menuUp(ptr, cancel); return; }
      if (ptr.next && !cancel) { G.audio.sfx('select'); this.toNext(); return; }
      if (this.run && this.run.up && this.state === 'play') this.run.up(ptr, cancel);
    },
    onKey(code, down, e) {
      if (down && (code === 'Escape' || code === 'KeyP')) { G.audio.sfx('blip'); if (this.paused) this.resume(); else if (this.state === 'play' || this.state === 'cpu' || this.state === 'intro') this.pause(); else if (this.state === 'after') this.toNext(); return; }
      if (this.paused) { this.menuKey(code, down); return; }
      if (this.state === 'intro') { if (down && (code === 'Enter' || code === 'Space' || code === 'GpA' || code === 'NumpadEnter')) { G.audio.sfx('select'); this.startRun(); } return; }
      if (this.state === 'after') { if (down && this.stateT > 0.5 && (code === 'Enter' || code === 'Space' || code === 'GpA' || code === 'NumpadEnter')) { G.audio.sfx('select'); this.toNext(); } return; }
      if (this.state === 'cpu') { if (down && (code === 'Enter' || code === 'Space' || code === 'GpA')) this.skipCpu(); return; }
      if (this.run && this.run.key) this.run.key(code, down, e);
    },
    update(dt) {
      G.art.aurora.update(dt);
      if (this.paused) return;
      this.stateT += dt;
      if (this.state === 'intro') {
        this.demoT += dt;
        if (this.demo) {
          this.demo.update(dt);
          if (this.demo.done || this.demoT > (this.demo.demoLen || 9)) { this.demo = this.ad.makeRun(this.c, this.turn, true); this.demo.hideHud = true; this.demoT = 0; }
        }
        G.audio.crowd(0.25); G.audio.quiet();
        return;
      }
      if (this.state === 'play' || this.state === 'cpu') {
        this.run.update(this.state === 'cpu' ? dt * 1.5 : dt);     // CPU jumps play a little faster
        if (this.run.done) this.finishTurn();
        return;
      }
      if (this.state === 'after') {
        if (this.run) this.run.update(dt * 0.5);
        G.audio.quiet(); G.audio.crowd(0.3);
        // a CPU rival's result moves on by itself after a moment (a player's result waits for a tap)
        if (this.turn && !this.turn.seats.some((x) => this.c.humans[x]) && this.stateT > 2.6) this.toNext();
      }
    },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, t = G.sceneTime, c = this.c;
      if (!c) return;
      if (this.state === 'intro') {
        if (this.demo) this.demo.render(ctx, { demo: true });
        this.drawIntro(ctx);
      } else if (this.run) {
        this.run.render(ctx);
        if (this.state === 'cpu') {
          const seat = this.turn.seats[0];
          G.ui.fillRR(ctx, s.l + 12 * u, s.t + 12 * u, 300 * u, 44 * u, 22 * u, 'rgba(6,10,34,0.6)');
          nameTag(ctx, c, seat, s.l + 22 * u, s.t + 34 * u, 18 * u);
        } else if (this.state === 'play' && this.stateT < 2.2 && this.turn) {
          const seats = this.turn.seats.filter((x) => c.humans[x]);
          if (seats.length === 1) { const a = Math.min(1, (2.2 - this.stateT) * 2); ctx.globalAlpha = a; G.chip(ctx, W / 2, Math.max(s.t + 120 * u, H * 0.3), c.comp[seats[0]].name, seats[0], { align: 'center', size: 18 }); ctx.globalAlpha = 1; }
        }
      }
      if (this.state === 'after') this.drawAfter(ctx);
      if (this.paused) {
        UI().dim(ctx, 0.6);
        UI().text(ctx, 'PAUSE', W / 2, this.buttons[0].y - 40 * u, { size: 34 * u, weight: 900, align: 'center', spacing: 4 });
      }
      this.drawButtons(ctx);
      void t;
    },
    drawIntro(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, c = this.c, E = G.eventById(this.ev), t = G.sceneTime;
      // the demo finger(s)
      if (this.demo && this.demo.fingers) for (const f of this.demo.fingers()) G.drawFinger(ctx, f, t);
      // top: event name and which event of how many
      const n = c.events.length, k = c.idx + 1;
      G.ui.fillRR(ctx, W / 2 - Math.min(W - 24 * u, 520 * u) / 2, s.t + 8 * u, Math.min(W - 24 * u, 520 * u), 64 * u, 18 * u, 'rgba(6,10,34,0.66)');
      UI().text(ctx, E.name, W / 2, s.t + 30 * u, { size: 26 * u, weight: 900, align: 'center', spacing: 2 });
      let sub = E.sub;
      if (this.ev === 'hopp') sub += ' · ' + this.turn.round + '. omgang';
      if (c.mode === 'champ') sub = 'Øvelse ' + k + ' av ' + n + ' · ' + sub;
      UI().text(ctx, sub, W / 2, s.t + 55 * u, { size: 13 * u, weight: 700, align: 'center', color: '#c8d4ff', shadow: false });
      // bottom card: whose turn + the three control words
      const cw = Math.min(G.portrait ? W - 24 * u : W * 0.6, 640 * u), ch = Math.min(150 * u, H * 0.3);
      const cx = G.portrait ? (W - cw) / 2 : s.l + 14 * u, cy = G.portrait ? this.startBtn.y - ch - 10 * u : H - s.b - ch - 14 * u;
      UI().panel(ctx, cx, cy, cw, ch, 16 * u, 0.8);
      const hs = this.turn.seats.filter((x) => c.humans[x]);
      if (hs.length === 2) {
        const S0 = G.SEATS[hs[0]], S1 = G.SEATS[hs[1]];
        UI().text(ctx, c.comp[hs[0]].name, cx + 18 * u, cy + 28 * u, { size: 24 * u, weight: 900, color: S0.light });
        const w0 = UI().measure(ctx, c.comp[hs[0]].name, 24 * u, 900);
        UI().text(ctx, 'MOT', cx + 28 * u + w0, cy + 29 * u, { size: 14 * u, weight: 800, color: '#c8d4ff' });
        UI().text(ctx, c.comp[hs[1]].name, cx + 70 * u + w0, cy + 28 * u, { size: 24 * u, weight: 900, color: S1.light });
        UI().text(ctx, '← venstre halvdel · høyre halvdel →', cx + 18 * u, cy + 52 * u, { size: 12 * u, weight: 700, color: '#c8d4ff', shadow: false });
      } else if (hs.length === 1) {
        const S = G.SEATS[hs[0]];
        G.ui.fillRR(ctx, cx + 16 * u, cy + 14 * u, 26 * u, 26 * u, 7 * u, S.col);
        UI().text(ctx, c.comp[hs[0]].name + ' – DIN TUR!', cx + 52 * u, cy + 28 * u, { size: UI().fitSize(ctx, c.comp[hs[0]].name + ' – DIN TUR!', 24 * u, cw - 70 * u, 900), weight: 900, color: S.light });
        const opp = this.turn.seats.find((x) => !c.humans[x]);
        if (opp != null) UI().text(ctx, 'mot ' + c.comp[opp].name + ' · ' + c.comp[opp].town, cx + 52 * u, cy + 51 * u, { size: 12 * u, weight: 700, color: '#c8d4ff', shadow: false });
      }
      const ctl = this.ad.controls, colw = (cw - 24 * u) / ctl.length;
      ctl.forEach(([a, b], i) => {
        const x = cx + 12 * u + i * colw + colw / 2, y = cy + ch - 44 * u;
        UI().text(ctx, a, x, y, { size: UI().fitSize(ctx, a, 16 * u, colw - 8 * u, 900), weight: 900, align: 'center', color: '#ffe08a' });
        UI().text(ctx, b, x, y + 21 * u, { size: UI().fitSize(ctx, b, 12 * u, colw - 6 * u, 700), weight: 700, align: 'center', color: '#dfe6ff', shadow: false });
      });
      // CPU results that just came in (and the standings so far)
      this.drawStandings(ctx, !G.portrait);
    },
    drawStandings(ctx, side) {
      const u = G.u, W = G.W, s = G.safe, c = this.c;
      const done = c.partial ? Object.keys(c.partial.done).map(Number) : [];
      let rows;
      if (this.ev === 'hopp') {
        rows = [0, 1, 2, 3].filter((x) => c.partial.jumps[x] && c.partial.jumps[x].length).map((x) => ({ seat: x, v: c.hoppTotal(x), txt: G.fmtNum(c.hoppTotal(x), 1) + ' p' })).sort((a, b) => b.v - a.v);
      } else {
        rows = done.map((x) => ({ seat: x, v: c.partial.done[x].value, txt: this.ad.display(c.partial.done[x]) })).sort((a, b) => a.v - b.v);
      }
      if (!rows.length) return;
      const w = Math.min(260 * u, W * 0.36), lh = 26 * u, h = 34 * u + rows.length * lh;
      const x = side ? W - s.r - w - 14 * u : (W - w) / 2, y = side ? s.t + 84 * u : s.t + 84 * u;
      if (!side && G.H < 700) return;
      UI().panel(ctx, x, y, w, h, 12 * u, 0.7);
      UI().text(ctx, this.ev === 'hopp' ? 'STILLING' : 'I MÅL', x + 14 * u, y + 17 * u, { size: 12 * u, weight: 900, color: '#a8b4e0', shadow: false });
      rows.forEach((r, i) => {
        const yy = y + 34 * u + i * lh + lh / 2 - 4 * u;
        UI().text(ctx, (i + 1) + '.', x + 14 * u, yy, { size: 14 * u, weight: 900, color: '#ffffff' });
        nameTag(ctx, c, r.seat, x + 36 * u, yy, 14 * u, { town: false });
        UI().text(ctx, r.txt, x + w - 14 * u, yy, { size: 14 * u, weight: 900, align: 'right', color: '#ffe08a' });
      });
    },
    drawAfter(ctx) {
      const u = G.u, W = G.W, H = G.H, c = this.c, a = Math.min(1, this.stateT * 4);
      ctx.globalAlpha = a;
      const list = this.after || [];
      const pw = Math.min(W - 24 * u, 560 * u), ph = Math.min(H - 150 * u, 130 * u + list.length * 70 * u);
      const px = (W - pw) / 2, py = Math.max(G.safe.t + 12 * u, (H - ph) / 2 - 40 * u);
      UI().panel(ctx, px, py, pw, ph, 18 * u, 0.86);
      list.forEach((o, i) => {
        const y = py + 40 * u + i * 76 * u;
        nameTag(ctx, c, o.seat, px + 22 * u, y, 20 * u);
        UI().text(ctx, o.main, px + pw - 22 * u, y + 2 * u, { size: 34 * u, weight: 900, align: 'right', color: '#ffffff' });
        UI().text(ctx, o.sub, px + pw - 22 * u, y + 32 * u, { size: 14 * u, weight: 800, align: 'right', color: '#ffe08a', shadow: false });
        if (o.detail && o.detail.judges) {
          // the five judges (the dropped marks dimmed)
          o.detail.judges.forEach((j, k) => {
            const dropped = o.detail.drop && o.detail.drop.includes(k);
            UI().text(ctx, G.fmtNum(j, 1), px + 26 * u + k * 44 * u, y + 32 * u, { size: 13 * u, weight: 800, color: dropped ? '#6a76a8' : '#dfe6ff', shadow: false });
          });
        }
        if (o.newRecord) {
          const k = 0.8 + 0.2 * Math.sin(this.stateT * 8);
          UI().text(ctx, 'NY REKORD!', px + pw / 2, y - 22 * u, { size: 18 * u * k, weight: 900, align: 'center', color: '#9effa8' });
        }
      });
      // where this puts them
      const rank = this.currentRank();
      if (rank) UI().text(ctx, rank, W / 2, py + ph - 24 * u, { size: 15 * u, weight: 800, align: 'center', color: '#c8d4ff', shadow: false });
      ctx.globalAlpha = 1;
    },
    currentRank() {
      const c = this.c, list = this.after || [];
      if (!list.length || !c.partial) return '';
      const seat = list[0].seat;
      if (this.ev === 'hopp') {
        const tots = [0, 1, 2, 3].filter((x) => c.partial.jumps[x] && c.partial.jumps[x].length).map((x) => [x, c.hoppTotal(x)]).sort((a, b) => b[1] - a[1]);
        const i = tots.findIndex((r) => r[0] === seat);
        return i >= 0 ? (i + 1) + '. plass etter ' + c.partial.round + '. omgang' + (c.partial.round === 2 ? '' : '') : '';
      }
      const done = Object.keys(c.partial.done).map(Number).map((x) => [x, c.partial.done[x].value]).sort((a, b) => a[1] - b[1]);
      const i = done.findIndex((r) => r[0] === seat);
      return i >= 0 ? 'Foreløpig ' + (i + 1) + '. plass av ' + done.length + ' i mål' : '';
    },
  });

  // ================= RESULTS (one event) =================
  G.scenes.results = simple({
    enter(p) {
      this.ev = p.ev; this.list = p.list || []; this.c = G.champ;
      G.audio.playSong(G.music.medal);
      setTimeout(() => { if (G.sceneName === 'results') G.audio.ensureSong(G.music.menu); }, 2600);
      const top = this.list[0];
      if (top && this.c && this.c.comp[top.seat].human) { G.audio.cheer(1, true); G.vibrate([40, 40, 80]); } else G.audio.cheer(0.6, false);
      // count medals for players
      if (this.c) for (const r of this.list) if (this.c.comp[r.seat].human && r.medal) G.totals.add(['', 'gold', 'silver', 'bronze'][r.medal]);
      this.layout();
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const bw = Math.min(280 * u, W - 40 * u), bh = 54 * u;
      const next = this.c && this.c.mode === 'champ' ? { label: 'MEDALJESTILLING', icon: 'medal', action: () => G.setScene('medals') } : { label: 'SEREMONI', icon: 'trophy', action: () => G.setScene('podium') };
      this.buttons = [Object.assign({ x: (W - bw) / 2, y: H - s.b - bh - 14 * u, w: bw, h: bh, primary: true, big: true }, next)];
    },
    onBack() { this.buttons[0].action(); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'Backspace')) { this.buttons[0].action(); return; } this.menuKey(code, down); },
    update(dt) { G.art.aurora.update(dt); Attract.update(dt); G.audio.crowd(0.35); },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, c = this.c, E = G.eventById(this.ev), ad = G.EV[this.ev], t = G.sceneTime;
      backdrop(ctx, 0.6);
      header(ctx, 'RESULTATER · ' + E.name, s.t + 32 * u);
      const pw = Math.min(W - 24 * u, 760 * u), rowH = Math.min(64 * u, (H - s.t - s.b - 190 * u) / 4.6);
      const ph = rowH * 4 + 56 * u, px = (W - pw) / 2, py = s.t + 64 * u;
      UI().panel(ctx, px, py, pw, ph, 16 * u, 0.8);
      const xs = { rank: px + 26 * u, name: px + 70 * u, cols: px + pw * 0.56, val: px + pw - 20 * u };
      UI().text(ctx, 'PLASS', xs.rank - 8 * u, py + 20 * u, { size: 11 * u, weight: 900, color: '#a8b4e0', shadow: false });
      const ncol = ad.cols.length, cw = Math.min(110 * u, (xs.val - 120 * u - xs.cols) / Math.max(1, ncol));
      if (pw > 520 * u) ad.cols.forEach((h, i) => UI().text(ctx, h.toUpperCase(), xs.cols + i * cw, py + 20 * u, { size: 11 * u, weight: 900, color: '#a8b4e0', shadow: false, align: 'center' }));
      UI().text(ctx, E.high ? 'POENG' : 'TID', xs.val, py + 20 * u, { size: 11 * u, weight: 900, color: '#a8b4e0', shadow: false, align: 'right' });
      this.list.forEach((r, i) => {
        const a = G.clamp((t - 0.25 - (3 - i) * 0.35) * 3, 0, 1);      // revealed from 4th to 1st
        if (a <= 0) return;
        ctx.globalAlpha = a;
        const y = py + 50 * u + i * rowH + rowH / 2 - 6 * u;
        if (r.medal) ctx.drawImage(medalPic(r.medal, 14 * u), xs.rank - 15 * u, y - 15 * u, 30 * u + 2, 30 * u + 2);
        else UI().text(ctx, r.rank + '.', xs.rank, y, { size: 20 * u, weight: 900, align: 'center' });
        nameTag(ctx, c, r.seat, xs.name, y, Math.min(20 * u, rowH * 0.36));
        if (pw > 520 * u) ad.colVals(r).forEach((v, k) => UI().text(ctx, v, xs.cols + k * cw, y, { size: 16 * u, weight: 800, align: 'center', color: '#dfe6ff', shadow: false }));
        UI().text(ctx, ad.display(r), xs.val, y, { size: 24 * u, weight: 900, align: 'right', color: r.rank === 1 ? '#ffe08a' : '#ffffff' });
        ctx.globalAlpha = 1;
      });
      // the record line
      const best = G.records.best(this.ev);
      if (best) UI().text(ctx, 'REKORD: ' + ad.recordFmt(best.value) + ' · ' + best.name + ' · ' + best.date, W / 2, py + ph + 18 * u, { size: 13 * u, weight: 800, align: 'center', color: '#9effa8', shadow: false });
      this.drawButtons(ctx);
    },
  });

  // ================= MEDAL TABLE =================
  G.scenes.medals = simple({
    enter() {
      this.c = G.champ;
      if (!this.c) { G.setScene('title'); return; }
      G.audio.ensureSong(G.music.menu);
      this.layout();
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe, c = this.c;
      const bw = Math.min(320 * u, W - 40 * u), bh = 54 * u;
      const over = c.over;
      const nextEv = !over ? G.eventById(c.event) : null;
      this.buttons = [{ x: (W - bw) / 2, y: H - s.b - bh - 14 * u, w: bw, h: bh, primary: true, big: true, label: over ? 'PREMIEUTDELING' : 'NESTE: ' + nextEv.name, icon: over ? 'trophy' : 'play', action: () => G.setScene(over ? 'podium' : 'event') },
        backButton(this, () => { G.saveChamp(c); G.setScene('title'); }, 'MENY')];
    },
    onBack() { G.saveChamp(this.c); G.setScene('title'); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'Backspace')) { this.onBack(); return; } this.menuKey(code, down); },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, c = this.c, t = G.sceneTime;
      backdrop(ctx, 0.6);
      header(ctx, 'MEDALJESTILLING', s.t + 34 * u);
      const rows = c.table();
      const pw = Math.min(W - 24 * u, 640 * u), rowH = Math.min(62 * u, (H - s.t - s.b - 200 * u) / 4.5);
      const ph = rowH * 4 + 60 * u, px = (W - pw) / 2, py = s.t + 66 * u;
      UI().panel(ctx, px, py, pw, ph, 16 * u, 0.8);
      const narrow = pw < 520 * u, cs = narrow ? 40 * u : 60 * u;
      const mx = [px + pw - 64 * u - cs * 3, px + pw - 64 * u - cs * 2, px + pw - 64 * u - cs], ptx = px + pw - 22 * u;
      [1, 2, 3].forEach((m, i) => ctx.drawImage(medalPic(m, 11 * u), mx[i] - 11 * u, py + 12 * u, 22 * u + 2, 22 * u + 2));
      UI().text(ctx, 'P', ptx, py + 23 * u, { size: 13 * u, weight: 900, align: 'right', color: '#a8b4e0', shadow: false });
      rows.forEach((r, i) => {
        const y = py + 56 * u + i * rowH + rowH / 2 - 6 * u;
        const a = G.clamp((t - i * 0.12) * 4, 0, 1);
        ctx.globalAlpha = a;
        UI().text(ctx, r.rank + '.', px + 24 * u, y, { size: 22 * u, weight: 900 });
        nameTag(ctx, c, r.seat, px + 62 * u, y, Math.min(narrow ? 16 * u : 20 * u, rowH * 0.36), { town: !narrow });
        [r.g, r.s, r.b].forEach((v, k) => UI().text(ctx, String(v), mx[k], y, { size: 22 * u, weight: 900, align: 'center', color: v ? '#ffffff' : '#5a6698' }));
        UI().text(ctx, String(r.pts), ptx, y, { size: 16 * u, weight: 800, align: 'right', color: '#c8d4ff' });
        ctx.globalAlpha = 1;
      });
      // the events done / to come
      const n = c.events.length, ew = Math.min(120 * u, (pw - 20 * u) / n);
      c.events.forEach((id, i) => {
        const E = G.eventById(id), x = W / 2 + (i - (n - 1) / 2) * ew, y = py + ph + 30 * u;
        const done = i < c.idx;
        G.ui.fillRR(ctx, x - ew * 0.42, y - 18 * u, ew * 0.84, 36 * u, 10 * u, done ? 'rgba(40,120,80,0.55)' : i === c.idx ? 'rgba(200,150,40,0.55)' : 'rgba(8,14,44,0.55)');
        G.ui.icon(ctx, E.icon, x - ew * 0.2, y, 9 * u, '#ffffff');
        if (done && c.results[id]) { const w = c.results[id][0]; G.ui.fillRR(ctx, x + ew * 0.02, y - 8 * u, 16 * u, 16 * u, 4 * u, G.SEATS[w.seat].col); }
        else if (H > 600) UI().text(ctx, i === c.idx ? 'NESTE' : '', x + ew * 0.12, y, { size: 10 * u, weight: 900, color: '#ffffff', shadow: false });
      });
      this.drawButtons(ctx);
    },
  });

  // ================= PODIUM =================
  G.scenes.podium = simple({
    enter() {
      this.c = G.champ;
      if (!this.c) { G.setScene('title'); return; }
      const c = this.c;
      this.rows = c.mode === 'champ' ? c.table() : (c.results[c.events[0]] || []).map((r) => ({ seat: r.seat, rank: r.rank }));
      this.fw = new G.Particles(900); this.fwT = 0.4; this.conf = new G.Particles(300);
      G.audio.playSong(G.music.anthem);
      G.audio.cheer(1, true);
      const win = this.rows[0];
      if (c.comp[win.seat].human) { G.totals.add('wins'); G.vibrate([60, 60, 60, 60, 120]); }
      if (c.mode === 'champ') G.totals.add('champs');
      c.over = true;
      G.saveChamp(c);
      this.layout();
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const bw = Math.min(250 * u, (W - 52 * u) / 2), bh = 52 * u;
      this.buttons = [
        { x: W / 2 - bw - 6 * u, y: H - s.b - bh - 12 * u, w: bw, h: bh, primary: true, label: this.c.mode === 'champ' ? 'NYTT MESTERSKAP' : 'IGJEN', icon: 'restart', fs: 15 * u, action: () => G.setScene('setup', { mode: this.c.mode }) },
        { x: W / 2 + 6 * u, y: H - s.b - bh - 12 * u, w: bw, h: bh, label: 'MENY', icon: 'back', sfx: 'back', action: () => G.setScene('title') },
      ];
    },
    onBack() { G.setScene('title'); },
    update(dt) {
      G.art.aurora.update(dt);
      Attract.update(dt * 0);
      const W = G.W, H = G.H;
      this.fwT -= dt;
      if (this.fwT <= 0) {
        this.fwT = 0.35 + Math.random() * 0.45;
        const cx = W * (0.12 + Math.random() * 0.76), cy = H * (0.1 + Math.random() * 0.28);
        const col = G.SEATS[Math.floor(Math.random() * 4)].light;
        const n = G.lowFx() ? 30 : 56;
        for (let i = 0; i < n; i++) { const a = (i / n) * TAU, sp = (120 + Math.random() * 80) * G.u; this.fw.add({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.3 + Math.random() * 0.6, kind: 'fw', col, s: 9 * G.u, g: 110 * G.u, drag: 1.3 }); }
        G.audio.sfx('firework', cx / W);
      }
      if (Math.random() < dt * 30) this.conf.add({ x: Math.random() * W, y: -10, vx: (Math.random() - 0.5) * 40, vy: 60 + Math.random() * 60, life: 6, kind: 'confetti', col: ['#ffd34a', '#d22a3a', '#2464d0', '#ffffff', '#23905a'][Math.floor(Math.random() * 5)], s: 14 * G.u, drag: 0.2 });
      this.fw.update(dt); this.conf.update(dt);
      G.audio.crowd(0.5);
    },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, c = this.c, t = G.sceneTime;
      // a night stadium: sky, aurora, mountains, then the podium on the snow with flags
      const hz = H * 0.52;
      G.backdrop(ctx, { horizon: hz, camX: 300, camY: 0, town: true, seed: 0, forest: true });
      ctx.fillStyle = 'rgba(6,10,30,0.35)'; ctx.fillRect(0, 0, W, H);
      this.fw.draw(ctx, (x, y) => [x, y], 1);
      const win = c.comp[this.rows[0].seat];
      UI().text(ctx, c.mode === 'champ' ? 'SAMMENLAGTVINNER' : G.eventById(c.events[0]).name, W / 2, s.t + 30 * u, { size: 16 * u, weight: 900, align: 'center', color: '#c8d4ff', spacing: 3 });
      UI().text(ctx, win.name + (win.town ? ' · ' + win.town : '') + '!', W / 2, s.t + 64 * u, { size: Math.min(40 * u, W / 14), weight: 900, align: 'center', color: G.SEATS[win.seat].light, spacing: 2 });
      // podium blocks 2-1-3
      const base = H - s.b - 104 * u, bw = Math.min(170 * u, W * 0.27);
      const blocks = [[1, -bw, 0.55], [0, 0, 0.85], [2, bw, 0.38]];
      const maxH = Math.min(150 * u, H * 0.2);
      // flags on poles rising behind the podium (in order of the ceremony)
      blocks.forEach(([rank, dx]) => {
        const r = this.rows[rank]; if (!r) return;
        const C = c.comp[r.seat];
        const poleH = Math.min(H * 0.42, 280 * u) * (rank === 0 ? 1 : 0.86), rise = G.smooth((t - 0.3 - rank * 0.15) / 3);
        const px = W / 2 + dx * 1.02, py = base - maxH;
        ctx.fillStyle = '#c8ccd8'; ctx.fillRect(px - 1.5 * u, py - poleH, 3 * u, poleH);
        G.art.flag(ctx, C.flag, px, py - poleH * (0.62 + 0.36 * rise) + 34 * u, 0, 48 * u, t, rank);
      });
      blocks.forEach(([rank, dx, hf]) => {
        const r = this.rows[rank]; if (!r) return;
        const x = W / 2 + dx - bw / 2 + 3 * u, h = maxH * hf, w = bw - 6 * u;
        const img = G.art.prop('pod|' + rank + '|' + Math.round(w) + '|' + Math.round(h), w, h, (x2) => {
          const g = x2.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0, '#f6f4ee'); g.addColorStop(1, '#a8b4d8');
          x2.fillStyle = g; x2.fillRect(0, 0, w, h);
          x2.fillStyle = 'rgba(255,255,255,0.7)'; x2.fillRect(0, 0, w, 4);
          x2.fillStyle = '#3a4470'; x2.font = `900 ${Math.min(h * 0.6, 44 * u)}px Arial`; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(String(rank + 1), w / 2, h * 0.55);
        });
        ctx.drawImage(img, x, base - h, w, h);
        // the athlete in their colours (arms up for the winner)
        const ppm = Math.min(70 * u, bw * 0.4);
        const jump = rank === 0 ? Math.abs(Math.sin(t * 3)) * 10 * u : 0;
        const P = rank === 0 ? { torso: 0, head: 0, lt: 0.12, lk: 0.1, la: 0, rt: -0.12, rk: 0.1, ra: 0, lu: -2.7, le: -0.2, ru: 2.7, re: 0.2 } : { torso: 0.05, head: 0, lt: 0.08, lk: 0.05, la: 0, rt: -0.08, rk: 0.05, ra: 0, lu: 0.2, le: -0.3, ru: -0.15, re: -0.3 };
        const e = G.fig.side(P, G.lookOf(r.seat, 'stand', r.seat + 1), ppm);
        G.fig.draw(ctx, e, x + w / 2, base - h - G.figFootY(P, 0.06) * ppm - jump);
        ctx.drawImage(medalPic(rank + 1, 11 * u), x + w / 2 - 11 * u, base - h - ppm * 0.62 - jump, 22 * u + 2, 22 * u + 2);
        const small = w < 150 * u;
        nameTag(ctx, c, r.seat, x + 4 * u, base + 16 * u, small ? 11 * u : 15 * u, { town: false });
        if (c.mode === 'champ' && r.g != null) UI().text(ctx, r.g + '–' + r.s + '–' + r.b, small ? x + w / 2 : x + w - 8 * u, base + (small ? 36 : 16) * u, { size: (small ? 11 : 13) * u, weight: 800, align: small ? 'center' : 'right', color: '#c8d4ff', shadow: false });
      });
      this.conf.draw(ctx, (x, y) => [x, y], 1);
      this.drawButtons(ctx);
    },
  });

  // ================= RECORDS =================
  G.scenes.records = simple({
    enter() { this.layout(); },
    layout() { this.buttons = [backButton(this, 'title')]; },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      backdrop(ctx, 0.62);
      header(ctx, 'REKORDER', s.t + 34 * u);
      const cols = G.portrait ? 1 : 2, gap = 12 * u;
      const pw = Math.min((W - s.l - s.r - 32 * u - gap * (cols - 1)) / cols, 420 * u);
      const rowsN = Math.ceil(G.EVENTS.length / cols);
      const ph = Math.min(200 * u, (H - s.t - s.b - 110 * u - gap * (rowsN - 1)) / rowsN);
      const x0 = (W - (pw * cols + gap * (cols - 1))) / 2;
      G.EVENTS.forEach((E, i) => {
        const x = x0 + (i % cols) * (pw + gap), y = s.t + 70 * u + Math.floor(i / cols) * (ph + gap);
        UI().panel(ctx, x, y, pw, ph, 14 * u, 0.78);
        G.ui.icon(ctx, E.icon, x + 22 * u, y + 20 * u, 9 * u, '#ffe08a');
        UI().text(ctx, E.name, x + 40 * u, y + 20 * u, { size: 15 * u, weight: 900 });
        const list = G.records.d[E.id], ad = G.EV[E.id];
        const lh = Math.min(24 * u, (ph - 44 * u) / 5);
        if (!list.length) UI().text(ctx, 'Ingen ennå – bli den første!', x + 18 * u, y + 52 * u, { size: 13 * u, weight: 700, color: '#a8b4e0', shadow: false });
        list.forEach((r, k) => {
          const yy = y + 46 * u + k * lh;
          UI().text(ctx, (k + 1) + '. ' + r.name, x + 18 * u, yy, { size: 13 * u, weight: k ? 700 : 900, color: k ? '#dfe6ff' : '#ffe08a', shadow: false });
          UI().text(ctx, G.LEVELS[r.level] ? G.LEVELS[r.level].toLowerCase() + ' · ' + r.date : r.date, x + pw * 0.38, yy, { size: 11 * u, weight: 600, color: '#8a96c8', shadow: false });
          UI().text(ctx, ad.recordFmt(r.value), x + pw - 16 * u, yy, { size: 14 * u, weight: 900, align: 'right', color: k ? '#ffffff' : '#ffe08a', shadow: false });
        });
      });
      const T = G.totals.d;
      UI().text(ctx, `Mesterskap: ${T.champs} · seire: ${T.wins} · medaljer: ${T.gold} gull, ${T.silver} sølv, ${T.bronze} bronse`, W / 2, H - s.b - 16 * u, { size: 12 * u, weight: 700, align: 'center', color: '#a8b4e0', shadow: false });
      this.drawButtons(ctx);
    },
  });

  // ================= SETTINGS =================
  G.scenes.settings = simple({
    enter() { this.resetArm = 0; this.verTaps = []; this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe, S = G.settings;
      const QL = { auto: 'AUTO', high: 'HØY', medium: 'MIDDELS', low: 'LAV' };
      const items = [
        { label: () => 'MUSIKK: ' + (S.music ? 'PÅ' : 'AV'), icon: 'music', action: () => { S.music = !S.music; G.saveSettings(); G.audio.applyVolumes(); if (S.music) G.audio.ensureSong(G.music.title); } },
        { label: () => 'LYD: ' + (S.sfx ? 'PÅ' : 'AV'), icon: 'sound', action: () => { S.sfx = !S.sfx; G.saveSettings(); G.audio.applyVolumes(); } },
        { label: () => 'PUBLIKUM: ' + (S.crowd !== false ? 'PÅ' : 'AV'), icon: 'user', action: () => { S.crowd = S.crowd === false; G.saveSettings(); G.audio.applyVolumes(); } },
        { label: () => 'VIBRASJON: ' + (S.haptics ? 'PÅ' : 'AV'), icon: 'check', action: () => { S.haptics = !S.haptics; G.saveSettings(); G.vibrate(30); } },
        { label: () => 'GRAFIKK: ' + QL[S.quality] + (S.quality === 'auto' ? ' (' + G.q().id + ')' : ''), icon: 'gear', action: () => { const o = ['auto', 'high', 'medium', 'low']; S.quality = o[(o.indexOf(S.quality) + 1) % 4]; G.saveSettings(); G.applyQuality(true); } },
        { label: () => (this.resetArm > G.time ? 'SIKKER? TRYKK IGJEN' : 'START SOM NY SPILLER'), icon: 'restart', action: () => { if (this.resetArm > G.time) { G.resetAll(); this.resetArm = 0; G.setScene('title'); } else this.resetArm = G.time + 3; } },
      ];
      const cols = W > 700 ? 2 : 1, gap = 12 * u, bw = Math.min(330 * u, (W - 40 * u - gap * (cols - 1)) / cols), bh = 52 * u;
      const rows = Math.ceil(items.length / cols), x0 = (W - (bw * cols + gap * (cols - 1))) / 2, y0 = Math.max(s.t + 70 * u, (H - rows * (bh + gap)) / 2);
      this.buttons = [backButton(this, 'title')].concat(items.map((it, i) => Object.assign({ x: x0 + (i % cols) * (bw + gap), y: y0 + Math.floor(i / cols) * (bh + gap), w: bw, h: bh, fs: 15 * u }, it)));
      this.ver = { x: W - s.r - 120 * u, y: H - s.b - 40 * u, w: 110 * u, h: 34 * u };
    },
    onPointerDown(ptr) {
      if (UI().inRect(this.ver, ptr.x, ptr.y)) {
        this.verTaps = this.verTaps.filter((x) => G.time - x < 2.5); this.verTaps.push(G.time);
        if (this.verTaps.length >= 5) { G.settings.fps = !G.settings.fps; G.saveSettings(); this.verTaps = []; this.toast = { text: 'FPS-MÅLER ' + (G.settings.fps ? 'PÅ' : 'AV'), t: G.time }; }
        return;
      }
      this.menuDown(ptr);
    },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      backdrop(ctx, 0.62);
      header(ctx, 'INNSTILLINGER', s.t + 34 * u);
      this.drawButtons(ctx);
      UI().text(ctx, 'v' + G.VERSION, this.ver.x + this.ver.w - 6 * u, this.ver.y + this.ver.h / 2, { size: 12 * u, weight: 700, align: 'right', color: 'rgba(200,210,255,0.6)', shadow: false });
      if (this.toast && G.time - this.toast.t < 2) G.banner(ctx, this.toast.text, H * 0.85, { size: 18 });
      void W;
    },
  });

  // ================= tool scene: one event run by a bot (?scene=view&ev=hopp&t=seconds) =================
  G.scenes.view = {
    enter(p) {
      this.ev = p.ev || 'hopp'; this.p = p;
      const seat = +(p.seat || 0), seed = +(p.seed || 3), demo = !!p.demo;
      const mk = {
        hopp: () => new G.HoppRun({ seat, level: 2, seed, demo, zoom: +(p.zoom || 1) }),
        skoyter: () => new G.SkateRun({ seats: [seat, (seat + 1) % 4], humans: [false, false], level: 2, seed, demo }),
        skiskyting: () => new G.BiathlonRun({ seat, level: 2, seed, demo, ghost: null }),
        slalam: () => new G.SlalomRun({ seat, level: 2, seed, demo, course: G.makeSlalomCourse(seed) }),
      };
      this.run = mk[this.ev]();
      const t = +(p.t || 0);
      for (let i = 0; i < t * 60; i++) { G.art.aurora.update(1 / 60); this.run.update(1 / 60); }
    },
    update(dt) { if (!this.p.freeze) { G.art.aurora.update(dt); this.run.update(dt); } },
    render(ctx) {
      if (this.p.nohud) this.run.hideHud = true;
      this.run.render(ctx);
      if (this.p.finger && this.run.fingers) for (const f of this.run.fingers()) G.drawFinger(ctx, f, G.time);
      if (this.p.logo) { const size = Math.min(G.W * 0.1, G.H * 0.15) * +this.p.logo; UI().logo(ctx, G.W / 2, G.H * +(this.p.logoy || 0.16) + size * 0.2, size, 1.2); }
    },
  };
})();
