'use strict';
/* Menus: title (a bot drives behind it), garage (car, colour, gearbox, rev the engine), radio, free drive
   (legs), records, settings, how to drive; and 'view' (a frozen or bot-driven look at any leg, for the tools). */
(function () {
  const G = window.G;
  const UI = () => G.ui;

  // ---------- a drive in the background ----------
  const Attract = (G.attract = {
    d: null, bot: null, legIdx: 0,
    ensure(force) {
      if (this.d && !force) return;
      const open = G.LEG_ORDER.filter((l) => G.progress.isUnlocked(l));
      const leg = open[Math.floor(Math.random() * open.length)] || 'oslo';
      this.d = new G.Drive({ legs: [leg], mode: 'attract', car: G.CARS[G.settings.car].id, seed: (Math.random() * 1e9) >>> 0, state: 'run' });
      const L = this.d.track.legs[0];
      this.d.p.z = 40 + Math.random() * L.len * 0.5;
      this.d.p.x = this.d.startX(this.d.track.seg(this.d.p.z));
      this.d.p.v = 30;
      this.d.traffic.length = 0;
      for (let k = 0; k < 30; k++) this.d.spawnTraffic(true);
      this.bot = new G.Bot(this.d, { skill: 'good', digital: false });
      const spec = this.d.spec;
      G.render.setCar(spec.id, (G.settings.colors[spec.id] != null ? spec.colors[G.settings.colors[spec.id]] : spec.colors[0])[1]);
      G.render.setLeg(leg);
      G.render.reset();
    },
    update(dt) {
      this.ensure();
      const d = this.d;
      this.bot.update(dt);
      d.step(dt);
      for (const e of d.events) if (e.type === 'attractEnd' || e.type === 'finish') this.restart = true;
      d.events.length = 0;
      if (d.p.z > d.track.legs[0].len - 300 || d.state === 'done') this.restart = true;
      if (this.restart) { this.restart = false; this.ensure(true); }
      G.render.update(dt, d);
    },
    draw(ctx, opts) { G.render.frame(this.d, Object.assign({ dt: 1 / 60, attract: true }, opts || {})); },
  });
  function backButton(scene, to) {
    const u = G.u, s = G.safe;
    return { x: s.l + 12 * u, y: s.t + 12 * u, w: 112 * u, h: 44 * u, label: KAL.t('TILBAKE', 'BACK'), icon: 'back', sfx: 'back', action: () => G.setScene(to || scene.backTo || 'title', scene.backParams) };
  }
  function header(ctx, text, y) {
    const u = G.u, tw = UI().measure(ctx, text, 26 * u, 900) + text.length * 4;
    const cx = Math.max(G.W / 2, G.safe.l + 136 * u + tw / 2);
    UI().text(ctx, text, cx, y, { size: UI().fitSize(ctx, text, 26 * u, G.W - G.safe.l - 140 * u, 900), weight: 900, align: 'center', spacing: 4 });
  }
  const simple = (o) => G.menuScene(Object.assign({
    onPointerDown(ptr) { this.menuDown(ptr); },
    onPointerUp(ptr, c) { this.menuUp(ptr, c); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'Backspace' || code === 'GpB')) { G.audio.sfx('back'); G.setScene(this.backTo || 'title', this.backParams); return; } this.menuKey(code, down); },
    onBack() { G.setScene(this.backTo || 'title', this.backParams); },
    onResize() { this.layout(); },
    update(dt) { Attract.update(dt); },
    render(ctx) { Attract.draw(ctx); UI().dim(ctx, this.dim == null ? 0.55 : this.dim); this.draw(ctx); this.drawButtons(ctx); },
  }, o));
  const carColor = (spec) => (G.settings.colors[spec.id] != null ? spec.colors[G.settings.colors[spec.id]] : spec.colors[0]);

  // ================= TITLE =================
  G.scenes.title = simple({
    dim: 0.25,
    enter() {
      Attract.ensure();
      G.audio.quietCar();
      if (G.audio.engine) G.audio.stopEngine();
      this.run = G.loadRun(G.store);
      if (!G.audio.seq && G.audio.c && G.STATIONS[G.settings.station].id !== 'off') G.audio.setStation(G.settings.station, true);
      this.layout();
    },
    onPointerDown(ptr) {
      if (!G.audio.seq && G.STATIONS[G.settings.station].id !== 'off') { G.audio.unlock(); setTimeout(() => { if (!G.audio.seq && G.sceneName === 'title') G.audio.setStation(G.settings.station, true); }, 60); }
      this.menuDown(ptr);
    },
    onBack() { G.toCalendar(); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'Backspace')) { G.toCalendar(); return; } this.menuKey(code, down); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const land = W > H * 1.1;
      const bw = Math.min(300 * u, W * 0.8), bh = 50 * u, gap = 10 * u;
      const items = [];
      if (this.run) items.push({ label: KAL.t('FORTSETT TUREN', 'CONTINUE THE TRIP'), icon: 'continue', primary: true, action: () => { G.maybeFullscreen(); G.setScene('drive', { snap: this.run, mode: this.run.mode, leg: this.run.legs[0] }); } });
      items.push({ label: KAL.t('KJØR HJEM TIL JUL', 'DRIVE HOME FOR CHRISTMAS'), icon: 'play', primary: !this.run, action: () => { G.store.del('run'); G.setScene('garage', { next: { mode: 'trip' } }); } });
      items.push({ label: KAL.t('FRI KJØRING', 'FREE DRIVE'), icon: 'road', action: () => G.setScene('legs') });
      if (G.scenes.netLobby) items.push({ label: KAL.t('PÅ NETT', 'ONLINE'), icon: 'net', action: () => G.setScene('netLobby') });
      items.push({ label: KAL.t('REKORDER', 'RECORDS'), icon: 'trophy', action: () => G.setScene('records') });
      items.push({ label: KAL.t('INNSTILLINGER', 'SETTINGS'), icon: 'gear', action: () => G.setScene('settings') });
      items.push({ label: KAL.t('SLIK KJØRER DU', 'HOW TO DRIVE'), icon: 'help', action: () => G.setScene('howto') });
      this.buttons = [];
      if (land) {
        // two columns at the sides, the car in the middle
        const bw2 = Math.min(250 * u, W * 0.27), half = Math.ceil(items.length / 2);
        const y0 = H - s.b - 18 * u - half * (bh + gap) + gap;
        items.forEach((it, k) => {
          const c = k < half ? 0 : 1, r = c ? k - half : k;
          const x = c ? W - s.r - 20 * u - bw2 : s.l + 20 * u;
          this.buttons.push(Object.assign({ x, y: y0 + r * (bh + gap), w: bw2, h: bh }, it));
        });
      } else {
        const y0 = Math.max(H * 0.44, H - s.b - 20 * u - items.length * (bh + gap) - 10 * u);
        items.forEach((it, k) => this.buttons.push(Object.assign({ x: W / 2 - bw / 2, y: y0 + k * (bh + gap), w: bw, h: bh }, it)));
      }
      this.buttons.push({ x: s.l + 12 * u, y: s.t + 12 * u, w: 124 * u, h: 44 * u, label: KAL.t('KALENDER', 'CALENDAR'), icon: 'cal', sfx: 'back', action: () => G.toCalendar() });
      if (G.installPrompt) this.buttons.push({ x: W - s.r - 136 * u, y: s.t + 12 * u, w: 124 * u, h: 44 * u, label: KAL.t('INSTALLER', 'INSTALL'), icon: 'check', action: () => G.promptInstall() });
      this.focus = 0;
    },
    draw(ctx) {
      const u = G.u, W = G.W, H = G.H, ui = UI();
      const land = W > H * 1.1;
      const size = Math.min(W * 0.13, H * (land ? 0.15 : 0.08), 110 * u, W * 0.88 / (ui.logoRatio() + 0.3));
      const cy = H * (land ? 0.22 : 0.2);
      // a soft dark band behind the logo so it reads over any scene
      const g = ctx.createLinearGradient(0, cy - size * 1.3, 0, cy + size * 1.4);
      g.addColorStop(0, 'rgba(3,6,22,0)'); g.addColorStop(0.5, 'rgba(3,6,22,0.45)'); g.addColorStop(1, 'rgba(3,6,22,0)');
      ctx.fillStyle = g; ctx.fillRect(0, cy - size * 1.3, W, size * 2.7);
      ui.logo(ctx, W / 2, cy, size, G.time);
      const sub = KAL.t('OSLO  →  TRONDHEIM  ·  JULAFTEN', 'OSLO  →  TRONDHEIM  ·  CHRISTMAS EVE'), subSize = Math.max(12 * u, size * 0.16);
      ui.text(ctx, sub, W / 2, cy + size * 0.78, { size: ui.fitSize(ctx, sub, subSize, W * 0.94 - sub.length * 3, 800), weight: 800, align: 'center', spacing: 3, color: '#e8eeff' });
      ui.text(ctx, KAL.t('Rekk hjem før midnatt', 'Make it home before midnight'), W / 2, cy + size * 0.78 + 24 * u, { size: Math.max(11 * u, size * 0.13), weight: 600, align: 'center', color: '#ffcf5a' });
      if (this.run) {
        const b = this.buttons[0];
        const leg = G.LEGS[this.run.legs[Math.min(this.run.legs.length - 1, G.Drive ? 0 : 0)]];
        ui.text(ctx, KAL.t('lagret tur · ', 'saved trip · ') + Math.ceil(this.run.timeLeft) + KAL.t(' s igjen', ' s left'), b.x + b.w / 2, b.y - 10 * u, { size: 11 * u, weight: 700, align: 'center', color: '#c9d6f5' });
      }
    },
  });

  // ================= GARAGE =================
  G.scenes.garage = simple({
    dim: 0.12,
    enter(o) {
      this.next = (o && o.next) || { mode: 'trip' };
      this.backTo = this.next.mode === 'free' ? 'legs' : 'title';
      this.idx = G.settings.car || 0;
      this.rev = 0; this.revT = 0;
      this.apply();
      G.audio.unlock();
      this.layout();
    },
    apply() {
      const spec = G.CARS[this.idx];
      G.settings.car = this.idx; G.saveSettings();
      G.render.setCar(spec.id, carColor(spec)[1]);
      if (G.audio.c) G.audio.setCar(spec);
      if (Attract.d) { Attract.d.spec = spec; }
    },
    exit() { G.audio.quietCar(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const bh = 48 * u;
      const by = H - s.b - bh - 16 * u;
      const spec = G.CARS[this.idx];
      this.buttons = [
        backButton(this),
        { x: s.l + 12 * u, y: H * 0.5 - 30 * u, w: 52 * u, h: 60 * u, label: '‹', fs: 34 * u, action: () => { this.idx = (this.idx + G.CARS.length - 1) % G.CARS.length; this.apply(); this.layout(); } },
        { x: W - s.r - 64 * u, y: H * 0.5 - 30 * u, w: 52 * u, h: 60 * u, label: '›', fs: 34 * u, action: () => { this.idx = (this.idx + 1) % G.CARS.length; this.apply(); this.layout(); } },
        { x: W / 2 - Math.min(150 * u, W * 0.3) - 6 * u, y: by, w: Math.min(150 * u, W * 0.3), h: bh, label: KAL.t('HØR MOTOREN', 'REV IT UP'), icon: 'sound', action: () => { G.audio.unlock(); if (!G.audio.engine) G.audio.setCar(spec); this.revT = 2.4; } },
        { x: W / 2 + 6 * u, y: by, w: Math.min(150 * u, W * 0.3), h: bh, label: KAL.t('NESTE', 'NEXT'), icon: 'play', primary: true, action: () => G.setScene('radio', { next: this.next }) },
      ];
      // colour swatches and the gearbox switch (top right in landscape, under the card in portrait)
      const sw = 30 * u, n = spec.colors.length;
      const sx = W / 2 - (n * (sw + 10 * u)) / 2;
      const sy = by - sw - 18 * u;
      spec.colors.forEach((c, k) => this.buttons.push({ x: sx + k * (sw + 10 * u), y: sy, w: sw, h: sw, label: '', swatch: c[1], cidx: k, action: () => { G.settings.colors[spec.id] = k; G.saveSettings(); this.apply(); } }));
      const land = W > H * 1.1;
      const py = s.t + 64 * u, gh = 44 * u;
      this.cardK = G.clamp((sy - 26 * u - py - (land ? 0 : gh + 12 * u)) / (190 * u), 0.5, 1);
      const gy = land ? s.t + 12 * u : py + 190 * u * this.cardK + 10 * u;
      if (!spec.ev) this.buttons.push({ x: land ? W - s.r - 176 * u : W / 2 - 82 * u, y: gy, w: 164 * u, h: gh, label: () => KAL.t('GIR: ', 'GEARS: ') + (G.settings.gearbox === 'manual' ? KAL.t('MANUELL', 'MANUAL') : 'AUTO'), action: () => { G.settings.gearbox = G.settings.gearbox === 'manual' ? 'auto' : 'manual'; G.saveSettings(); } });
      this.focus = this.buttons.length - 1 - (spec.ev ? 0 : 1) - n;
      this.focus = 4;
    },
    update(dt) {
      // the car stands on the road; the engine revs on request
      const A = Attract;
      if (!A.d) A.ensure();
      const d = A.d, spec = G.CARS[this.idx];
      d.spec = spec;
      d.p.v = 0; d.p.yaw = 0; d.p.steer = 0;
      d.traffic.length = 0;
      G.render.update(dt, d);
      if (this.revT > 0) {
        this.revT -= dt;
        const t = 2.4 - this.revT;
        // two blips and a long pull to the limiter
        const target = t < 0.25 ? 0.6 : t < 0.55 ? 0.1 : t < 0.8 ? 0.7 : t < 1.1 ? 0.1 : t < 2.0 ? 1 : 0;
        this.rev += (target - this.rev) * Math.min(1, dt * (target > this.rev ? 7 : 3.5));
        const rpm = spec.ev ? this.rev * 9000 : spec.idle + this.rev * (spec.redline - spec.idle);
        G.audio.drive({ rpm, load: target > this.rev ? 1 : target > 0.2 ? 0.5 : 0, v: 0, surf: 2 });
      } else if (G.audio.engine) { this.rev *= 1 - dt * 3; G.audio.drive({ rpm: spec.ev ? 0 : spec.idle + this.rev * 2000, load: 0.05, v: 0, surf: 2 }); }
    },
    render(ctx) {
      const d = Attract.d;
      if (d) G.render.frame(d, { dt: 1 / 60, attract: true });
      UI().dim(ctx, 0.12);
      this.draw(ctx); this.drawButtons(ctx);
      for (const b of this.buttons) if (b.swatch) {
        ctx.fillStyle = b.swatch; ctx.beginPath(); ctx.arc(b.x + b.w / 2, b.y + b.h / 2, b.w * 0.36, 0, Math.PI * 2); ctx.fill();
        const sel = (G.settings.colors[G.CARS[this.idx].id] || 0) === b.cidx;
        if (sel) { ctx.strokeStyle = '#ffcf5a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x + b.w / 2, b.y + b.h / 2, b.w * 0.5, 0, Math.PI * 2); ctx.stroke(); }
      }
    },
    draw(ctx) {
      const u = G.u, W = G.W, H = G.H, ui = UI(), spec = G.CARS[this.idx];
      header(ctx, KAL.t('VELG BIL', 'PICK A CAR'), G.safe.t + 34 * u);
      // the card: name, type, a line, stats. Its natural height is ~190u; on short screens the whole card scales
      // down (k) so it never runs into the colour swatches below it
      const py = G.safe.t + 64 * u;
      const k = this.cardK || 1;
      const pw = Math.min(380 * u, W * 0.84), px = W / 2 - pw / 2, ph = 190 * u * k;
      ui.panel(ctx, px, py, pw, ph, 14 * u * k, 0.62);
      let y = py + 30 * u * k;
      ui.text(ctx, spec.name, W / 2, y, { size: 34 * u * k, weight: 900, align: 'center', spacing: 4 * k, color: '#ffffff' });
      y += 28 * u * k;
      ui.text(ctx, spec.kind, W / 2, y, { size: 12 * u * k, weight: 800, align: 'center', spacing: 2 * k, color: '#ffcf5a' });
      y += 20 * u * k;
      ui.text(ctx, spec.blurb, W / 2, y, { size: ui.fitSize(ctx, spec.blurb, 12.5 * u * k, pw - 24 * u, 600), weight: 600, align: 'center', color: '#e8eeff' });
      y += 24 * u * k;
      const topK = spec.ev ? 250 : Math.round(this.topSpeed(spec) * 3.6 / 5) * 5;
      const grip = spec.grip * (spec.drive === 'AWD' ? 1.12 : 1) * (1 - spec.slide * 0.12);
      const stats = [
        [KAL.t('EFFEKT', 'POWER'), spec.hp + KAL.t(' hk', ' hp'), spec.hp / 600],
        [KAL.t('VEKT', 'WEIGHT'), spec.kg + ' kg', 1 - (spec.kg - 1200) / 1300],
        [KAL.t('TOPPFART', 'TOP SPEED'), topK + KAL.t(' km/t', ' km/h'), (topK - 200) / 100],
        [KAL.t('GREP I SNØ', 'SNOW GRIP'), spec.drive, (grip - 0.8) / 0.4],
      ];
      const sw = pw - 40 * u, lh = 21 * u * k;
      for (const [kk, v, f] of stats) {
        ui.text(ctx, kk, px + 20 * u, y + 2, { size: 11 * u * k, weight: 800, spacing: 1, color: '#c9d6f5' });
        ui.text(ctx, v, px + pw - 20 * u, y + 2, { size: 12 * u * k, weight: 800, align: 'right', color: '#ffffff' });
        const bx = px + 118 * u * Math.max(0.75, k), bw = sw - (118 * u * Math.max(0.75, k)) - 56 * u * Math.max(0.75, k);
        ctx.fillStyle = 'rgba(10,16,46,0.7)'; ctx.fillRect(bx, y - 2 * u * k, bw, 6 * u * k);
        ctx.fillStyle = '#ffcf5a'; ctx.fillRect(bx, y - 2 * u * k, bw * G.clamp(f, 0.08, 1), 6 * u * k);
        y += lh;
      }
      const cc = carColor(spec);
      ui.text(ctx, G.colorName(cc), W / 2, this.buttons.find((b) => b.swatch).y - 10 * u, { size: 11 * u, weight: 800, align: 'center', spacing: 2, color: '#e8eeff' });
    },
    topSpeed(spec) {
      if (spec._top) return spec._top;
      const d = new G.Drive({ legs: ['oslo'], mode: 'free', car: spec.id, traffic: false, state: 'run', single: true });
      d.track.curve.fill(0); d.track.y.fill(0);
      for (let k = 0; k < 60 * 70; k++) { d.sub(1 / 60); if (d.p.z > 3000) { d.p.z -= 2000; d.lastSeg = d.track.seg(d.p.z); } }
      spec._top = d.p.v;
      return d.p.v;
    },
  });

  // ================= RADIO =================
  G.scenes.radio = simple({
    dim: 0.4,
    enter(o) {
      this.next = (o && o.next) || { mode: 'trip' };
      this.backTo = 'garage'; this.backParams = { next: this.next };
      this.sel = G.settings.station;
      G.audio.unlock();
      if (G.audio.c) G.audio.setStation(this.sel, true);
      this.layout();
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const land = W > H * 1.1;
      const bw = Math.min(land ? 250 * u : 320 * u, land ? (W - 80 * u) / 2 : W * 0.86), bh = 64 * u, gap = 12 * u;
      this.buttons = [backButton(this)];
      const y0 = s.t + 110 * u;
      G.STATIONS.forEach((st, k) => {
        const c = land ? k % 2 : 0, r = land ? Math.floor(k / 2) : k;
        this.buttons.push({ x: land ? W / 2 + (c ? gap / 2 : -bw - gap / 2) : W / 2 - bw / 2, y: y0 + r * (bh + gap), w: bw, h: bh, label: '', station: k, on: true, action: () => { this.sel = k; G.settings.station = k; G.saveSettings(); G.audio.setStation(k); } });
      });
      const kb = Math.min(260 * u, W * 0.7);
      this.buttons.push({ x: W / 2 - kb / 2, y: H - s.b - 66 * u, w: kb, h: 54 * u, label: KAL.t('KJØR!', 'DRIVE!'), icon: 'play', primary: true, big: true, action: () => this.go() });
      this.focus = this.buttons.length - 1;
    },
    go() {
      const n = this.next;
      G.maybeFullscreen();
      G.setScene('drive', { mode: n.mode, leg: n.leg, station: this.sel, car: G.CARS[G.settings.car].id });
    },
    draw(ctx) {
      const u = G.u, ui = UI();
      header(ctx, KAL.t('VELG RADIO', 'TUNE IN'), G.safe.t + 34 * u);
      const tip = KAL.t('Du kan bytte kanal underveis: trykk på radioen nede til høyre (R på tastaturet).', 'Change station as you drive: tap the radio at the bottom right (or press R).');
      ui.text(ctx, tip, G.W / 2, G.safe.t + 76 * u, { size: ui.fitSize(ctx, tip, 12.5 * u, G.W * 0.9, 600), weight: 600, align: 'center', color: '#c9d6f5' });
    },
    render(ctx) {
      Attract.draw(ctx); UI().dim(ctx, 0.4); this.draw(ctx); this.drawButtons(ctx);
      const u = G.u, ui = UI();
      for (const b of this.buttons) {
        if (b.station == null) continue;
        const st = G.STATIONS[b.station], sel = this.sel === b.station;
        if (sel) ui.fillRR(ctx, b.x - 3, b.y - 3, b.w + 6, b.h + 6, 14 * u, 'rgba(255,207,90,0.25)', '#ffcf5a', 2);
        ui.text(ctx, st.freq, b.x + 16 * u, b.y + b.h / 2, { size: 22 * u, weight: 900, color: sel ? '#ffcf5a' : '#9fb0d8' });
        ui.text(ctx, st.name, b.x + 92 * u, b.y + 22 * u, { size: ui.fitSize(ctx, st.name, 16 * u, b.w - 100 * u, 900), weight: 900, color: '#ffffff' });
        const sub = st.id === 'off' ? st.mood : '♪ ' + st.song;
        ui.text(ctx, sub, b.x + 92 * u, b.y + 44 * u, { size: ui.fitSize(ctx, sub, 11.5 * u, b.w - 100 * u, 700), weight: 700, color: '#c9d6f5' });
        if (sel && st.id !== 'off') for (let k = 0; k < 5; k++) { const h = (0.3 + 0.7 * Math.abs(Math.sin(G.time * (3 + k) + k))) * 18 * u; ctx.fillStyle = '#ffcf5a'; ctx.fillRect(b.x + b.w - 50 * u + k * 7 * u, b.y + b.h / 2 + 9 * u - h, 4 * u, h); }
      }
    },
  });

  // ================= FREE DRIVE: legs =================
  G.scenes.legs = simple({
    enter() { this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      this.buttons = [backButton(this)];
      const land = W > H * 1.1;
      const cols = land ? 2 : 1;
      const bw = Math.min(330 * u, (W - 40 * u - (cols - 1) * 12 * u) / cols), bh = Math.min(56 * u, (H - s.t - s.b - 110 * u) / Math.ceil(G.LEG_ORDER.length / cols) - 8 * u);
      const x0 = W / 2 - (cols * bw + (cols - 1) * 12 * u) / 2, y0 = s.t + 78 * u;
      G.LEG_ORDER.forEach((id, k) => {
        const c = k % cols, r = Math.floor(k / cols);
        const open = G.progress.isUnlocked(id);
        this.buttons.push({ x: x0 + c * (bw + 12 * u), y: y0 + r * (bh + 8 * u), w: bw, h: bh, label: '', leg: id, on: open, action: () => { if (!open) { G.audio.sfx('deny'); return; } G.setScene('garage', { next: { mode: 'free', leg: id } }); } });
      });
      this.focus = 1;
    },
    draw(ctx) {
      const u = G.u, ui = UI();
      header(ctx, KAL.t('FRI KJØRING', 'FREE DRIVE'), G.safe.t + 34 * u);
    },
    render(ctx) {
      Attract.draw(ctx); UI().dim(ctx, 0.55); this.draw(ctx); this.drawButtons(ctx);
      const u = G.u, ui = UI();
      for (const b of this.buttons) {
        if (!b.leg) continue;
        const L = G.LEGS[b.leg], best = G.progress.d.best[b.leg], open = b.on;
        ui.text(ctx, L.name, b.x + 14 * u, b.y + b.h * 0.36, { size: ui.fitSize(ctx, L.name, 15 * u, b.w * 0.6, 900), weight: 900, color: open ? '#ffffff' : '#7d88aa' });
        ui.text(ctx, L.from + ' → ' + L.to + '  ·  ' + L.road, b.x + 14 * u, b.y + b.h * 0.72, { size: ui.fitSize(ctx, L.from + ' → ' + L.to + '  ·  ' + L.road, 10.5 * u, b.w * 0.62, 700), weight: 700, color: open ? '#c9d6f5' : '#6a7596' });
        if (!open) ui.icon(ctx, 'lock', b.x + b.w - 26 * u, b.y + b.h / 2, 9 * u, '#7d88aa');
        else if (best) ui.text(ctx, G.fmtTime(best.t, 1), b.x + b.w - 14 * u, b.y + b.h / 2, { size: 14 * u, weight: 900, align: 'right', color: '#ffcf5a' });
      }
      ui.text(ctx, KAL.t('Etapper låses opp når du når dem på turen hjem.', 'Legs unlock when you reach them on the trip home.'), G.W / 2, G.H - G.safe.b - 16 * u, { size: 11.5 * u, weight: 600, align: 'center', color: '#c9d6f5' });
    },
  });

  // ================= RECORDS =================
  G.scenes.records = simple({
    enter() { this.layout(); },
    layout() { this.buttons = [backButton(this)]; this.focus = 0; },
    draw(ctx) {
      const u = G.u, ui = UI(), W = G.W, P = G.progress.d;
      header(ctx, KAL.t('REKORDER', 'RECORDS'), G.safe.t + 34 * u);
      const pw = Math.min(560 * u, W * 0.92), px = W / 2 - pw / 2;
      let y = G.safe.t + 80 * u;
      const lh = Math.max(12, Math.min(22 * u, (G.H - y - G.safe.b - 24 * u) / 14.4));
      const fs = Math.min(13 * u, lh * 0.74);
      ui.panel(ctx, px, y - 18 * u, pw, lh * 13.6 + 30 * u, 14 * u, 0.66);
      ui.text(ctx, KAL.t('HELE TUREN', 'WHOLE TRIP'), px + 18 * u, y, { size: fs, weight: 900, spacing: 2, color: '#ffcf5a' }); y += lh;
      for (const r of G.ROUTES) {
        const b = P.trips[r.id];
        ui.text(ctx, r.name, px + 18 * u, y, { size: fs, weight: 700, color: '#e8eeff' });
        const rt = b ? G.fmtTime(b.t, 1) + '  ·  ' + G.carById(b.car).name + KAL.t('  ·  kl. ', '  ·  home ') + G.fmtClock(b.clock) : '—';
        ui.text(ctx, rt, px + pw - 18 * u, y, { size: ui.fitSize(ctx, rt, fs, pw * 0.52, 800), weight: 800, align: 'right', color: '#ffffff' });
        y += lh;
      }
      y += lh * 0.5;
      ui.text(ctx, KAL.t('ETAPPER', 'LEGS'), px + 18 * u, y, { size: fs, weight: 900, spacing: 2, color: '#ffcf5a' }); y += lh;
      for (const id of G.LEG_ORDER) {
        const b = P.best[id];
        ui.text(ctx, G.LEGS[id].name, px + 18 * u, y, { size: fs * 0.96, weight: 700, color: P.unlocked[id] ? '#e8eeff' : '#6a7596' });
        ui.text(ctx, b ? G.fmtTime(b.t, 2) + '  ·  ' + G.carById(b.car).name : '—', px + pw - 18 * u, y, { size: fs * 0.96, weight: 800, align: 'right', color: '#ffffff' });
        y += lh;
      }
      y += lh * 0.4;
      const T = P.totals;
      ui.text(ctx, KAL.en
        ? Math.round(T.km) + ' km driven  ·  ' + T.trips + (T.trips === 1 ? ' trip' : ' trips') + '  ·  home ' + T.home + (T.home === 1 ? ' time' : ' times')
        : Math.round(T.km) + ' km kjørt  ·  ' + T.trips + ' turer  ·  hjemme ' + T.home + ' ganger', W / 2, y, { size: fs * 0.92, weight: 700, align: 'center', color: '#c9d6f5' });
    },
  });

  // ================= SETTINGS =================
  const QL = { auto: 'AUTO', high: KAL.t('HØY', 'HIGH'), medium: KAL.t('MIDDELS', 'MEDIUM'), low: KAL.t('LAV', 'LOW') };
  const onOff = (v) => (v ? KAL.t('PÅ', 'ON') : KAL.t('AV', 'OFF'));
  G.scenes.settings = simple({
    enter() { this.taps = 0; this.confirm = false; this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe, S = G.settings;
      const land = W > H * 1.1;
      const rows = land ? 5 : 9, gap = Math.min(10 * u, H * 0.018), y0 = s.t + 74 * u;
      const bw = Math.min(300 * u, land ? (W - 60 * u) / 2 : W * 0.86);
      // from the header down to the help line at the bottom
      const bh = Math.max(28, Math.min(48 * u, (H - s.b - 62 * u - y0 - (rows - 1) * gap) / rows));
      const items = [
        { label: () => KAL.t('GRAFIKK: ', 'GRAPHICS: ') + QL[S.quality] + (S.quality === 'auto' ? ' (' + G.q().id + ')' : ''), action: () => { const o = ['auto', 'high', 'medium', 'low']; S.quality = o[(o.indexOf(S.quality) + 1) % 4]; G.saveSettings(); G.applyQuality(true); } },
        { label: () => KAL.t('MUSIKK: ', 'MUSIC: ') + S.music, vol: 'music' },
        { label: () => KAL.t('LYD OG MOTOR: ', 'SOUND AND ENGINE: ') + S.sfx, vol: 'sfx' },
        { label: () => KAL.t('STYRING: ', 'STEERING: ') + (S.steer === 'tilt' ? KAL.t('VIPP BRETTET', 'TILT THE TABLET') : KAL.t('HOLD HALVDELER', 'HOLD HALVES')), action: () => { S.steer = S.steer === 'tilt' ? 'touch' : 'tilt'; if (S.steer === 'tilt') G.input.askTilt(); G.saveSettings(); } },
        { label: () => KAL.t('GIRKASSE: ', 'GEARBOX: ') + (S.gearbox === 'manual' ? KAL.t('MANUELL', 'MANUAL') : KAL.t('AUTOMAT', 'AUTOMATIC')), action: () => { S.gearbox = S.gearbox === 'manual' ? 'auto' : 'manual'; G.saveSettings(); } },
        { label: () => KAL.t('FART I: ', 'SPEED IN: ') + (S.units === 'mph' ? 'MPH' : KAL.t('KM/T', 'KM/H')), action: () => { S.units = S.units === 'mph' ? 'kmh' : 'mph'; G.saveSettings(); } },
        { label: () => KAL.t('FULLSKJERM: ', 'FULL SCREEN: ') + onOff(S.fullscreen), action: () => { S.fullscreen = !S.fullscreen; G.saveSettings(); if (S.fullscreen) G.goFullscreen(); else if (G.isFullscreen()) G.exitFullscreen(); } },
        { label: () => KAL.t('VIBRASJON: ', 'VIBRATION: ') + onOff(S.haptics), action: () => { S.haptics = !S.haptics; G.saveSettings(); G.vibrate(30); } },
        { label: () => (this.confirm ? KAL.t('TRYKK IGJEN FOR Å SLETTE ALT', 'TAP AGAIN TO ERASE EVERYTHING') : KAL.t('NULLSTILL FREMGANG', 'RESET PROGRESS')), action: () => { if (!this.confirm) { this.confirm = true; return; } G.resetAll(); this.confirm = false; Attract.ensure(true); } },
      ];
      this.buttons = [backButton(this)];
      const cols = land ? 2 : 1;
      const x0 = W / 2 - (cols * bw + (cols - 1) * gap) / 2;
      items.forEach((it, k) => {
        const c = k % cols, r = Math.floor(k / cols);
        const b = Object.assign({ x: x0 + c * (bw + gap), y: y0 + r * (bh + gap), w: bw, h: bh }, it);
        if (it.vol) {
          b.action = () => { S[it.vol] = (S[it.vol] + 1) % 11; G.saveSettings(); G.audio.applyVolumes(); G.audio.sfx('blip'); };
        }
        this.buttons.push(b);
      });
      // the version: tap five times for the FPS meter
      this.verRect = { x: W - s.r - 120 * u, y: H - s.b - 34 * u, w: 110 * u, h: 30 * u };
      this.focus = 1;
    },
    onPointerDown(ptr) {
      if (UI().inRect(this.verRect, ptr.x, ptr.y)) {
        if (++this.taps >= 5) { this.taps = 0; G.settings.fps = !G.settings.fps; G.saveSettings(); this.toast = KAL.t('FPS-MÅLER ', 'FPS METER ') + onOff(G.settings.fps); this.toastT = 2; }
        return;
      }
      this.menuDown(ptr);
    },
    update(dt) { Attract.update(dt); if (this.toastT > 0) this.toastT -= dt; },
    draw(ctx) {
      const u = G.u, ui = UI();
      header(ctx, KAL.t('INNSTILLINGER', 'SETTINGS'), G.safe.t + 34 * u);
      const v = this.verRect;
      ui.text(ctx, KAL.t('versjon ', 'version ') + G.VERSION, v.x + v.w, v.y + v.h / 2, { size: 11 * u, weight: 700, align: 'right', color: '#9fb0d8' });
      const help = KAL.t('Musikk og lyd: trykk for å gå 0 → 10. Grafikk AUTO justerer seg etter maskinen.', 'Music and sound: tap to step 0 → 10. Graphics AUTO adapts to the device.');
      ui.text(ctx, help, G.W / 2, G.H - G.safe.b - 52 * u, { size: ui.fitSize(ctx, help, 11.5 * u, G.W * 0.9, 600), weight: 600, align: 'center', color: '#c9d6f5' });
      if (this.toastT > 0) ui.text(ctx, this.toast, G.W / 2, G.H * 0.88, { size: 16 * u, weight: 900, align: 'center', color: '#7dffa8' });
    },
  });

  // ================= HOW TO =================
  G.scenes.howto = simple({
    dim: 0.62,
    enter() { G.progress.setHowto(); this.layout(); },
    layout() { const u = G.u; this.buttons = [backButton(this)]; this.focus = 0; },
    draw(ctx) {
      const u = G.u, ui = UI(), W = G.W, H = G.H, t = G.time;
      header(ctx, KAL.t('SLIK KJØRER DU', 'HOW TO DRIVE'), G.safe.t + 34 * u);
      const land = W > H * 1.1;
      // a little tablet with the two halves lighting up in turn
      const tw = Math.min(land ? 260 * u : 240 * u, W * 0.7), th = tw * 0.62;
      const tx = land ? W * 0.27 - tw / 2 : W / 2 - tw / 2, ty = G.safe.t + 80 * u;
      const phase = Math.floor(t / 1.2) % 3;
      ui.fillRR(ctx, tx - 8 * u, ty - 8 * u, tw + 16 * u, th + 16 * u, 16 * u, 'rgba(20,26,60,0.9)', 'rgba(170,200,255,0.5)', 1.5);
      ctx.fillStyle = phase === 0 || phase === 2 ? 'rgba(255,207,90,0.45)' : 'rgba(255,255,255,0.06)'; ctx.fillRect(tx, ty, tw / 2 - 1, th);
      ctx.fillStyle = phase === 1 || phase === 2 ? 'rgba(255,207,90,0.45)' : 'rgba(255,255,255,0.06)'; ctx.fillRect(tx + tw / 2 + 1, ty, tw / 2 - 1, th);
      const lab = (KAL.en ? ['STEER LEFT', 'STEER RIGHT', 'BRAKE'] : ['STYR TIL VENSTRE', 'STYR TIL HØYRE', 'BREMS'])[phase];
      ui.text(ctx, lab, tx + tw / 2, ty + th / 2, { size: 16 * u, weight: 900, align: 'center', spacing: 2, color: '#ffffff' });
      for (const k of [0, 1]) if (phase === k || phase === 2) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(tx + (k ? tw * 0.82 : tw * 0.18), ty + th * 0.7, 12 * u, 0, Math.PI * 2); ctx.fill(); }
      const lines = KAL.en ? [
        ['HOLD', 'the left or right half of the screen to steer. Both at once = brake.'],
        ['GAS', 'takes care of itself. Bends push the car outwards: steer against it, and let go a little early.'],
        ['TIME', 'counts down. The checkpoint at each leg gives more time. The clock shows Christmas Eve.'],
        ['ROAD', 'At Kolomoen you choose: keep left for E6 over Dovrefjell, right for Rv3 through Østerdalen.'],
        ['TRAFFIC', 'Pass on the centre line when it is tight. Close behind a truck you get a slipstream.'],
        ['RADIO', 'Tap the radio at the bottom right to change station.'],
        ['GEARS', 'MANUAL in the garage or settings: − and + in the top corners (Q/E on the keyboard).'],
        ['KEYBOARD', 'arrows/WASD steer, space brakes, R radio, P pause. Gamepad: stick, LT brake, LB/RB gears.'],
      ] : [
        ['HOLD', 'venstre eller høyre halvdel av skjermen for å styre. Begge samtidig = brems.'],
        ['GASS', 'går av seg selv. I svingene presser bilen utover: styr imot, og slipp litt før.'],
        ['TID', 'teller ned. Sjekkpunktet ved hver etappe gir mer tid. Klokka er julaftens kveld.'],
        ['VEI', 'Ved Kolomoen velger du: hold til venstre for E6 over Dovrefjell, høyre for Rv3 gjennom Østerdalen.'],
        ['TRAFIKK', 'Kjør forbi på midtlinja når det er trangt. Tett bak en trailer får du slipstrøm.'],
        ['RADIO', 'Trykk på radioen nede til høyre for å bytte kanal.'],
        ['GIR', 'MANUELL i garasjen eller innstillingene: − og + oppe i hjørnene (Q/E på tastaturet).'],
        ['TASTATUR', 'piler/WASD styrer, mellomrom bremser, R radio, P pause. Spillkontroll: stikke, LT brems, LB/RB gir.'],
      ];
      const x = land ? W * 0.52 : G.safe.l + 20 * u, w = land ? W * 0.45 : W - 40 * u;
      let y = land ? G.safe.t + 84 * u : ty + th + 34 * u;
      const lh = Math.min(land ? 38 * u : 34 * u, (H - y - G.safe.b - 20 * u) / lines.length);
      // wrap each explanation to the width; shrink a little if it does not fit the height
      let fs = 12.5 * u, wrapped;
      for (let tries = 0; tries < 6; tries++) {
        wrapped = lines.map(([k, v]) => [k, ui.wrap(ctx, v, w - 86 * u, fs, 600)]);
        const need = wrapped.reduce((a, [, ls]) => a + ls.length * fs * 1.3 + fs * 0.7, 0);
        if (need <= H - y - G.safe.b - 16 * u) break;
        fs *= 0.9;
      }
      for (const [k, ls] of wrapped) {
        ui.text(ctx, k, x, y, { size: Math.min(12 * u, fs), weight: 900, spacing: 1.5, color: '#ffcf5a' });
        for (const l of ls) { ui.text(ctx, l, x + 84 * u, y, { size: fs, weight: 600, color: '#e8eeff' }); y += fs * 1.3; }
        y += fs * 0.7;
      }
    },
  });

  // ================= VIEW (tools) =================
  // ?scene=view&leg=oslo&at=0.3&car=jerv&bot=1&v=180&frozen=1
  G.scenes.view = {
    enter(o) {
      const leg = o.leg || 'oslo';
      const legs = o.route ? G.ROUTES.find((r) => r.id === o.route).legs : [leg];
      this.d = new G.Drive({ legs, mode: 'free', car: o.car || 'jerv', seed: +(o.seed || 5), traffic: o.traffic !== '0' });
      const L = this.d.track.legs[0];
      this.d.p.z = (+(o.at || 0)) * L.len + 12 + (+(o.z || 0));
      this.d.p.x = o.x != null ? +o.x : this.d.startX(this.d.track.seg(this.d.p.z));
      this.d.state = 'run'; this.d.p.v = +(o.v || 0) / 3.6;
      this.d.traffic.length = 0;
      for (let k = 0; k < 40; k++) this.d.spawnTraffic(true);
      this.bot = o.bot ? new G.Bot(this.d, { skill: 'good' }) : null;
      this.frozen = !!o.frozen;
      const spec = G.carById(o.car || 'jerv');
      G.render.setCar(spec.id, o.color ? '#' + o.color : spec.colors[0][1]);
      G.render.setLeg(this.d.track.legIds[this.d.track.legOf[this.d.track.seg(this.d.p.z)]]);
      G.render.reset();
      for (let k = 0; k < 40; k++) { if (this.bot) this.bot.update(1 / 60); this.d.step(1 / 60); G.render.update(1 / 60, this.d); }
      this.hud = !!o.hud; this.logo = o.logo ? (+o.logo || 1) : 0;
    },
    update(dt) {
      if (this.frozen) dt = 0;
      if (this.bot) this.bot.update(dt);
      this.d.step(dt);
      this.d.events.length = 0;
      G.render.setLeg(this.d.track.legIds[this.d.track.legOf[this.d.track.seg(this.d.p.z)]]);
      G.render.update(dt, this.d);
    },
    render(ctx) {
      G.render.frame(this.d, { dt: 1 / 60 });
      if (this.hud) G.hud.draw(ctx, { d: this.d, banners: [], hintA: 0 });
      if (this.logo) {
        const size = Math.min(G.W * 0.14, G.H * 0.17, G.W * 0.88 / (G.ui.logoRatio() + 0.3)) * this.logo;
        const g = ctx.createLinearGradient(0, 0, 0, size * 2.6);
        g.addColorStop(0, 'rgba(3,6,22,0.55)'); g.addColorStop(1, 'rgba(3,6,22,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, size * 2.6);
        G.ui.logo(ctx, G.W / 2, size * 1.05, size, 0);
      }
    },
  };
})();
