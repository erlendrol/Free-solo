'use strict';
/* Menus: title (NISSERENNET first, with four CPU nisser racing behind it), missions, wardrobe, high scores,
   settings, how to play, credits. */
(function () {
  const G = window.G;
  const UI = () => G.ui;
  const TAU = Math.PI * 2;

  // ---------- in the background of the title and the menus: four CPU nisser racing (racescenes.js) ----------
  const Attract = (G.attract = {
    ensure(force) { G.raceAttract.ensure(force); },
    update(dt) { G.raceAttract.update(dt); },
    draw(ctx) { G.raceAttract.draw(ctx); },
  });
  function backdrop(ctx, dim) {
    Attract.draw(ctx);
    UI().dim(ctx, dim == null ? 0.5 : dim);
  }
  function backButton(scene, to) {
    const u = G.u, s = G.safe;
    return { x: s.l + 12 * u, y: s.t + 12 * u, w: 110 * u, h: 44 * u, label: 'BACK', icon: 'back', sfx: 'back', action: () => G.setScene(to || scene.backTo || 'title') };
  }
  function header(ctx, text, y) {
    // centred, but never under the BACK button on narrow screens
    const u = G.u, tw = UI().measure(ctx, text, 26 * u, 900) + text.length * 4;
    const cx = Math.max(G.W / 2, G.safe.l + 134 * u + tw / 2);
    UI().text(ctx, text, cx, y, { size: UI().fitSize(ctx, text, 26 * u, G.W - G.safe.l - 140 * u, 900), weight: 900, align: 'center', spacing: 4 });
  }
  // shared plumbing for simple menu scenes
  const simple = (o) => G.menuScene(Object.assign({
    onPointerDown(ptr) { this.menuDown(ptr); },
    onPointerUp(ptr, c) { this.menuUp(ptr, c); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'Backspace')) { G.audio.sfx('back'); G.setScene(this.backTo || 'title'); return; } this.menuKey(code, down); },
    onBack() { G.setScene(this.backTo || 'title'); },
    onResize() { this.layout(); },
    update(dt) { Attract.update(dt); },
  }, o));

  // ================= TITLE =================
  G.scenes.title = G.menuScene({
    enter() {
      Attract.ensure();
      G.audio.ensureSong(G.music.title);
      G.audio.setIntensity(0);
      G.audio.quiet();
      this.saved = G.savedRun();
      this.layout();
    },
    onResize() { this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const items = [
        { label: 'MISSIONS', icon: 'list', action: () => G.setScene('missions') },
        { label: 'WARDROBE', icon: 'hat', action: () => G.setScene('wardrobe') },
        { label: 'SCORES', icon: 'trophy', action: () => G.setScene('scores') },
        { label: 'HOW TO', icon: 'help', action: () => G.setScene('howto') },
        { label: 'SETTINGS', icon: 'gear', action: () => G.setScene('settings') },
        { label: KAL.t('KALENDER', 'CALENDAR'), icon: 'cal', action: () => G.toCalendar() },
      ];
      let buttons;
      if (G.portrait) {
        const cols = 3, gap = 10 * u, bw = Math.min(118 * u, (W - s.l - s.r - 32 * u - gap * 2) / cols), bh = 68 * u;
        const x0 = (W - (bw * cols + gap * (cols - 1))) / 2, y0 = H - s.b - 16 * u - bh * 2 - gap;
        buttons = items.map((it, i) => Object.assign({ x: x0 + (i % cols) * (bw + gap), y: y0 + Math.floor(i / cols) * (bh + gap), w: bw, h: bh, stack: true }, it));
      } else {
        const n = items.length, gap = 10 * u, bw = Math.min(96 * u, (W - s.l - s.r - 40 - gap * (n - 1)) / n), bh = 66 * u;
        const x0 = (W - (bw * n + gap * (n - 1))) / 2, y0 = H - s.b - 14 * u - bh;
        buttons = items.map((it, i) => Object.assign({ x: x0 + i * (bw + gap), y: y0, w: bw, h: bh, stack: true }, it));
      }
      // NISSERENNET is the big one; under it the race on several devices and the ride on your own (go on with a
      // saved ride, or a new one)
      {
        const bw = Math.min(340 * u, W - s.l - s.r - 32 * u), bh = 66 * u;
        this.raceBtn = { x: (W - bw) / 2, y: this.tapY() - bh / 2, w: bw, h: bh, label: KAL.t('NISSERENNET', 'ELF RACE'), icon: 'flag', primary: true, big: true, fs: 26 * u, action: () => G.setScene('raceSetup') };
        buttons.push(this.raceBtn);
        const row = [{ label: KAL.t('PÅ NETT', 'ONLINE'), icon: 'net', action: () => G.setScene('raceNet', { back: 'title' }) }];
        if (this.saved) {
          row.push({ label: KAL.t('FORTSETT TUREN', 'CONTINUE RIDE'), icon: 'play', action: () => this.go(false) });
          row.push({ label: KAL.t('NY TUR', 'NEW RIDE'), icon: 'restart', action: () => this.go(true) });
        } else row.push({ label: KAL.t('KJELKETUR', 'SLED RIDE'), icon: 'sled', action: () => this.go(false) });
        const gap = 10 * u, h = 42 * u;
        const w = Math.min(this.saved ? 150 * u : 168 * u, (W - s.l - s.r - 24 * u - gap * (row.length - 1)) / row.length);
        let x = (W - (w * row.length + gap * (row.length - 1))) / 2;
        const y = this.tapY() + bh / 2 + 22 * u;
        for (const it of row) { buttons.push(Object.assign({ x, y, w, h, fs: 13 * u }, it)); x += w + gap; }
        this.rowY = y + h;
      }
      if (G.installPrompt && !G.isStandalone()) {
        const bw = 120 * u, bh = 36 * u;
        buttons.push({ x: W - s.r - bw - 12 * u, y: s.t + 12 * u, w: bw, h: bh, label: 'INSTALL', fs: 13 * u, action: () => G.promptInstall() });
      }
      this.chip = { x: s.l + 12 * u, y: s.t + 12 * u, w: 210 * u, h: 44 * u, action: () => G.setScene('missions') };
      this.buttons = buttons;
      if (this.focus >= buttons.length || !this.kb) this.focus = buttons.indexOf(this.raceBtn);
    },
    logoY() { return G.H * (G.portrait ? 0.2 : 0.2) + G.safe.t * 0.5; },
    logoSize() { return Math.min(G.W * (G.portrait ? 0.115 : 0.085), G.H * 0.14, G.W * 0.86 / (UI().logoRatio() + 0.3)); },
    tapY() { return G.portrait ? G.H * 0.47 : G.H * 0.49; },
    go(fresh) {
      const saved = G.savedRun();
      if (saved && !fresh) { G.setScene('game', { cont: saved }); return; }
      if (saved && fresh) { if (saved.stats) G.progress.finishRun(saved.stats); G.store.del('run'); }
      G.setScene('game', {});
    },
    onPointerDown(ptr) {
      if (UI().inRect(this.chip, ptr.x, ptr.y)) { ptr.chip = true; return; }
      this.menuDown(ptr);
    },
    onPointerUp(ptr, cancel) {
      if (cancel) { this.pressedBtn = null; return; }
      if (ptr.chip) { G.audio.sfx('select'); this.chip.action(); return; }
      this.menuUp(ptr, cancel);
    },
    onKey(code, down) {
      if (!down) return;
      if (code === 'Space' || ((code === 'Enter' || code === 'GpA') && !this.kb)) { G.audio.sfx('select'); G.setScene('raceSetup'); return; }
      if (code === 'Escape') { G.toCalendar(); return; }
      if (/^Arrow|Tab/.test(code)) this.kb = true;
      this.menuKey(code, down);
    },
    onBack() { G.toCalendar(); },
    update(dt) { Attract.update(dt); },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, t = G.sceneTime;
      Attract.draw(ctx);
      // soft darkening behind the logo and the buttons
      let g = ctx.createLinearGradient(0, 0, 0, H * 0.45);
      g.addColorStop(0, 'rgba(3,6,22,0.55)'); g.addColorStop(1, 'rgba(3,6,22,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.45);
      g = ctx.createLinearGradient(0, H * 0.6, 0, H);
      g.addColorStop(0, 'rgba(3,6,22,0)'); g.addColorStop(1, 'rgba(3,6,22,0.6)');
      ctx.fillStyle = g; ctx.fillRect(0, H * 0.6, W, H * 0.4);
      const ly = this.logoY(), ls = this.logoSize();
      UI().logo(ctx, W / 2, ly, ls, t);
      const sub = KAL.t('JULENATT  ·  KAPPKJØRING FOR 1–4 NISSER', 'CHRISTMAS NIGHT  ·  A RACE FOR 1–4 ELVES');
      UI().text(ctx, sub, W / 2, ly + ls * 0.78, { size: UI().fitSize(ctx, sub, Math.max(11, ls * 0.17), Math.min(W - 30 * u, W - 8 * u - sub.length * 3), 800), weight: 800, align: 'center', spacing: 3, color: '#cfe0ff' });
      // the race button breathes a little, with a glow behind it
      const rb = this.raceBtn, a = 0.5 + 0.5 * Math.sin(t * 3.2), S = G.art.spr;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.18 + 0.14 * a;
      ctx.drawImage(S.warm, rb.x - rb.w * 0.15, rb.y - rb.h * 1.1, rb.w * 1.3, rb.h * 3.2);
      ctx.restore();
      const tag = KAL.t('én knapp hver  ·  mot CPU eller hverandre', 'one button each  ·  against the CPU or each other');
      UI().text(ctx, tag, W / 2, rb.y - 14 * u, { size: UI().fitSize(ctx, tag, 12 * u, W - 24 * u, 800), weight: 800, align: 'center', color: '#ffe08a', alpha: 0.9 });
      if (this.saved) UI().text(ctx, KAL.t('kjelketuren din står på ', 'your sled ride is waiting at ') + G.fmtNum(this.saved.x || 0) + ' m', W / 2, this.rowY + 16 * u, { size: 11 * u, weight: 700, align: 'center', color: '#c8d4ff', alpha: 0.85 });
      // level chip
      const c = this.chip, P = G.progress;
      UI().panel(ctx, c.x, c.y, c.w, c.h, c.h / 2, 0.6);
      UI().text(ctx, 'LEVEL ' + P.level, c.x + 16 * u, c.y + c.h * 0.36, { size: 13 * u, weight: 900, spacing: 1, shadow: false });
      UI().text(ctx, P.rank(), c.x + 16 * u, c.y + c.h * 0.7, { size: 11 * u, weight: 800, spacing: 1, color: '#a8f0ff', shadow: false });
      const st = P.status(null);
      for (let i = 0; i < 3; i++) {
        const dx = c.x + c.w - 22 * u - (2 - i) * 18 * u, dy = c.y + c.h / 2;
        ctx.beginPath(); ctx.arc(dx, dy, 6 * u, 0, TAU);
        if (st[i].done) { ctx.fillStyle = '#3ad07a'; ctx.fill(); } else { ctx.strokeStyle = 'rgba(200,215,255,0.7)'; ctx.lineWidth = 1.5; ctx.stroke(); }
      }
      this.drawButtons(ctx);
      const fresh = G.progress.d.fresh.length;
      if (fresh) {
        const b = this.buttons[1];
        ctx.beginPath(); ctx.arc(b.x + b.w - 8 * u, b.y + 8 * u, 7 * u, 0, TAU); ctx.fillStyle = '#ff4a5a'; ctx.fill();
      }
    },
  });

  // ================= MISSIONS =================
  G.scenes.missions = simple({
    enter(p) { this.backTo = (p && p.back) || 'title'; this.layout(); },
    layout() { this.buttons = [backButton(this)]; },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, P = G.progress;
      backdrop(ctx, 0.55);
      header(ctx, 'MISSIONS', s.t + 34 * u);
      const pw = Math.min(600 * u, W - 24), x = (W - pw) / 2;
      let y = s.t + 74 * u;
      const ph = Math.min(H - y - s.b - 12, 380 * u);
      UI().panel(ctx, x, y, pw, ph, 18 * u, 0.78);
      y += 36 * u;
      UI().text(ctx, 'LEVEL ' + P.level, W / 2, y, { size: 30 * u, weight: 900, align: 'center' });
      y += 30 * u;
      UI().text(ctx, P.rank(), W / 2, y, { size: 15 * u, weight: 900, align: 'center', spacing: 3, color: '#a8f0ff' });
      y += 30 * u;
      const st = P.status(null);
      const rowH = Math.min(52 * u, (ph - 190 * u) / 3);
      for (let i = 0; i < 3; i++) { G.scenes.game.missionRow(ctx, x + 22 * u, y, pw - 44 * u, rowH - 8 * u, st[i], false); y += rowH; }
      y += 14 * u;
      UI().text(ctx, 'Complete all three to rank up.', W / 2, y, { size: 14 * u, weight: 700, align: 'center', color: '#c8d4ff' });
      const nx = P.nextUnlock();
      if (nx) UI().text(ctx, 'Next unlock: ' + nx.name + ' (' + G.CAT_NAMES[nx.cat].toLowerCase() + ') at level ' + nx.lvl, W / 2, y + 26 * u, { size: 13 * u, weight: 700, align: 'center', color: '#ffd34a' });
      this.drawButtons(ctx);
    },
  });

  // ================= WARDROBE =================
  const CATS = ['sled', 'hat', 'scarf', 'trail'];
  G.scenes.wardrobe = simple({
    enter(p) { this.backTo = (p && p.back) || 'title'; this.cat = this.cat || 'sled'; this.shake = 0; this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const b = [backButton(this)];
      const land = !G.portrait;
      const px = land ? W * 0.5 : 12 * u, py = land ? s.t + 70 * u : H * 0.42;
      const pw = land ? W * 0.5 - s.r - 16 * u : W - 24 * u;
      const tw = (pw - 3 * 8 * u) / 4, th = 40 * u;
      CATS.forEach((c, i) => b.push({ x: px + i * (tw + 8 * u), y: py, w: tw, h: th, label: G.CAT_NAMES[c], fs: 13 * u, on: true, cat: c, tab: true, action: () => { this.cat = c; this.layout(); } }));
      const items = G.COSMETICS[this.cat];
      const iy = py + th + 12 * u, ih = Math.min(54 * u, (H - s.b - 12 * u - iy - (items.length - 1) * 8 * u) / items.length);
      items.forEach((it, i) => {
        b.push({ x: px, y: iy + i * (ih + 8 * u), w: pw, h: ih, item: it, label: '', action: () => {
          if (G.progress.equip(this.cat, it.id)) { G.audio.sfx('equip'); }
          else { this.shake = 0.4; this.shakeId = it.id; G.audio.sfx('blip'); }
        } });
      });
      this.buttons = b;
      this.prev = land ? { x: W * 0.25, y: H * 0.56, s: Math.min(W * 0.4, H * 0.55) / 2.2 } : { x: W / 2, y: H * 0.3, s: Math.min(W * 0.7, H * 0.3) / 2.2 };
    },
    update(dt) { Attract.update(dt); if (this.shake > 0) this.shake -= dt; },
    render(ctx) {
      const u = G.u, W = G.W, s = G.safe, P = G.progress;
      backdrop(ctx, 0.6);
      header(ctx, 'WARDROBE', s.t + 34 * u);
      // preview on a little snow drift
      const pv = this.prev, ppm = pv.s;
      const eq = P.d.equip;
      ctx.save();
      ctx.beginPath(); ctx.ellipse(pv.x, pv.y + 0.08 * ppm, 1.6 * ppm, 0.25 * ppm, 0, 0, TAU);
      const g = ctx.createRadialGradient(pv.x, pv.y, 0, pv.x, pv.y, 1.6 * ppm); g.addColorStop(0, 'rgba(230,240,255,0.9)'); g.addColorStop(1, 'rgba(230,240,255,0)');
      ctx.fillStyle = g; ctx.fill();
      ctx.restore();
      this.drawTrailPreview(ctx, pv, eq.trail);
      const t = G.sceneTime;
      // scarf tails waving
      const cols = G.render.scarfCols(eq.scarf);
      const nx = pv.x + (-0.2 + Math.sin(0.18) * 0.47 - 0.04) * ppm, ny = pv.y + (-0.34 - Math.cos(0.18) * 0.47 + 0.06) * ppm;
      for (let i = 0; i < 7; i++) {
        const a0 = Math.PI + 0.25 + Math.sin(t * 6 - i * 0.7) * 0.15;
        const x0 = nx + Math.cos(a0) * i * 0.11 * ppm, y0 = ny + Math.sin(a0) * i * 0.11 * ppm + Math.sin(t * 7 - i) * i * 0.01 * ppm;
        const x1 = nx + Math.cos(a0) * (i + 1) * 0.11 * ppm, y1 = ny + Math.sin(a0) * (i + 1) * 0.11 * ppm + Math.sin(t * 7 - i - 1) * (i + 1) * 0.01 * ppm;
        ctx.strokeStyle = !cols ? `hsl(${(150 + i * 22 + t * 40) % 360},80%,60%)` : eq.scarf === 'svarthvit' ? cols[i % 2] : i % 3 === 2 ? cols[1] : cols[0];
        ctx.lineWidth = 0.13 * ppm * (1 - i / 9); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      ctx.save(); ctx.translate(pv.x, pv.y); ctx.scale(ppm, ppm);
      G.render.drawSled(ctx, eq.sled);
      G.render.drawNisse(ctx, { crouch: 0.15 + Math.sin(t * 2) * 0.05, arms: 'hold', eq, pom: Math.sin(t * 2.4) * 0.3, t });
      ctx.restore();
      // tabs and items
      for (const b of this.buttons) {
        if (b.tab) { b.on = b.cat === this.cat; UI().button(ctx, b, this.pressedBtn === b, false); continue; }
        if (!b.item) { UI().button(ctx, b, this.pressedBtn === b, false); continue; }
        const it = b.item, unlocked = P.d.unlocked[this.cat].indexOf(it.id) >= 0, on = eq[this.cat] === it.id;
        const dx = this.shake > 0 && this.shakeId === it.id ? Math.sin(this.shake * 60) * 6 * u : 0;
        ctx.save(); ctx.translate(dx, 0);
        UI().fillRR(ctx, b.x, b.y, b.w, b.h, 12 * u, on ? 'rgba(60,200,120,0.3)' : this.pressedBtn === b ? 'rgba(60,80,150,0.85)' : 'rgba(16,24,62,0.78)',
          on ? '#7dffb0' : 'rgba(170,200,255,0.3)', on ? 2 : 1);
        const cy = b.y + b.h / 2;
        if (unlocked) {
          UI().text(ctx, it.name, b.x + 18 * u, cy, { size: 16 * u, weight: 900, spacing: 1, shadow: false });
          if (on) UI().icon(ctx, 'check', b.x + b.w - 26 * u, cy, 9 * u, '#7dffb0');
          if (P.d.fresh.indexOf(this.cat + ':' + it.id) >= 0) UI().text(ctx, 'NEW', b.x + b.w - (on ? 60 : 22) * u, cy, { size: 11 * u, weight: 900, align: 'right', color: '#ff7a8a', shadow: false });
        } else {
          UI().text(ctx, it.name, b.x + 18 * u, cy, { size: 16 * u, weight: 900, spacing: 1, color: '#6a76a0', shadow: false });
          UI().icon(ctx, 'lock', b.x + b.w - 90 * u, cy, 8 * u, '#8a96c0');
          UI().text(ctx, 'LEVEL ' + it.lvl, b.x + b.w - 16 * u, cy, { size: 12 * u, weight: 900, align: 'right', color: '#8a96c0', shadow: false });
        }
        ctx.restore();
      }
    },
    drawTrailPreview(ctx, pv, trail) {
      if (trail === 'none') return;
      const ppm = pv.s, t = G.sceneTime, S = G.art.spr;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) {
        const k = ((t * 1.5 + i / 14) % 1);
        const x = pv.x - (0.8 + k * 2.2) * ppm, y = pv.y - (0.25 + Math.sin(i * 2.1 + t) * 0.12) * ppm;
        const s = (0.1 + k * 0.12) * ppm;
        ctx.globalAlpha = 1 - k;
        if (trail === 'stjerner') ctx.drawImage(S.star, x - s * 1.5, y - s * 1.5, s * 3, s * 3);
        else if (trail === 'regnbue') { ctx.fillStyle = `hsl(${(i * 26 + t * 120) % 360},90%,65%)`; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill(); }
        else if (trail === 'nordlys') { ctx.fillStyle = `hsla(${140 + Math.sin(i + t) * 60},90%,65%,0.5)`; ctx.fillRect(x - s, y - s * 3, s * 2, s * 6); }
        else ctx.drawImage(S.gold, x - s, y - s, s * 2, s * 2);
      }
      ctx.restore();
    },
  });

  // ================= SCORES =================
  G.scenes.scores = simple({
    enter() { this.layout(); },
    layout() { this.buttons = [backButton(this)]; },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, d = G.progress.d;
      backdrop(ctx, 0.55);
      header(ctx, 'HIGH SCORES', s.t + 34 * u);
      const pw = Math.min(560 * u, W - 24), x = (W - pw) / 2;
      let y = s.t + 74 * u;
      const ph = Math.min(H - y - s.b - 12, 420 * u);
      UI().panel(ctx, x, y, pw, ph, 18 * u, 0.78);
      y += 34 * u;
      const half = pw / 4;
      UI().text(ctx, 'BEST DISTANCE', x + half, y, { size: 11 * u, weight: 900, align: 'center', spacing: 2, color: '#a8b4e0' });
      UI().text(ctx, 'BEST SCORE', x + half * 3, y, { size: 11 * u, weight: 900, align: 'center', spacing: 2, color: '#a8b4e0' });
      y += 28 * u;
      UI().text(ctx, G.fmtNum(d.best.dist) + ' m', x + half, y, { size: 28 * u, weight: 900, align: 'center' });
      UI().text(ctx, G.fmtNum(d.best.score), x + half * 3, y, { size: 28 * u, weight: 900, align: 'center', color: '#ffe08a' });
      y += 36 * u;
      const rowH = Math.min(30 * u, (ph - 230 * u) / 5);
      for (let i = 0; i < 5; i++) {
        const e = d.scores[i];
        UI().text(ctx, (i + 1) + '.', x + 30 * u, y, { size: 16 * u, weight: 900, color: '#a8b4e0', shadow: false });
        if (e) {
          UI().text(ctx, G.fmtNum(e.score), x + pw * 0.46, y, { size: 17 * u, weight: 900, align: 'right', shadow: false });
          UI().text(ctx, G.fmtNum(e.dist) + ' m', x + pw - 30 * u, y, { size: 15 * u, weight: 700, align: 'right', color: '#c8d4ff', shadow: false });
        } else UI().text(ctx, '—', x + pw * 0.46, y, { size: 16 * u, weight: 700, align: 'right', color: '#5a6690', shadow: false });
        y += rowH;
      }
      y += 12 * u;
      const tt = d.totals;
      const line = `${G.fmtNum(tt.runs)} rides  ·  ${G.fmtNum(tt.dist)} m  ·  ${G.fmtNum(tt.delivered)} presents  ·  ${G.fmtNum(tt.flips)} flips`;
      const fs = UI().fitSize(ctx, line, 14 * u, pw - 30 * u, 700);
      UI().text(ctx, line, W / 2, Math.min(y + 8 * u, x + 1e9), { size: fs, weight: 700, align: 'center', color: '#c8d4ff' });
      this.drawButtons(ctx);
    },
  });

  // ================= SETTINGS =================
  G.scenes.settings = simple({
    enter(p) { this.backTo = (p && p.back) || 'title'; this.confirm = 0; this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const items = [
        { label: () => 'MUSIC: ' + (G.settings.music ? 'ON' : 'OFF'), icon: 'music', action: () => { G.settings.music = !G.settings.music; G.saveSettings(); G.audio.applyVolumes(); if (G.settings.music) G.audio.ensureSong(G.music.title); } },
        { label: () => 'SOUND: ' + (G.settings.sfx ? 'ON' : 'OFF'), icon: 'sound', action: () => { G.settings.sfx = !G.settings.sfx; G.saveSettings(); G.audio.applyVolumes(); G.audio.sfx('select'); } },
        { label: () => 'VIBRATION: ' + (G.settings.haptics ? 'ON' : 'OFF'), action: () => { G.settings.haptics = !G.settings.haptics; G.saveSettings(); G.vibrate(30); } },
        { label: () => 'GRAPHICS: ' + (G.settings.quality === 'auto' ? 'AUTO (' + G.q().id + ')' : G.settings.quality.toUpperCase()), action: () => {
          const q = ['auto', 'high', 'medium', 'low'];
          G.settings.quality = q[(q.indexOf(G.settings.quality) + 1) % q.length];
          G.saveSettings(); G.applyQuality(true);
        } },
        { label: 'CREDITS', icon: 'info', action: () => G.setScene('credits') },
        { label: () => (this.confirm > 0 ? 'SURE? TAP AGAIN' : 'START OVER'), action: () => {
          if (this.confirm > 0) { G.resetAll(); this.confirm = 0; G.setScene('title'); return; }
          this.confirm = 3;
        } },
      ];
      const bw = Math.min(340 * u, W - 40), bh = Math.min(50 * u, (H - s.t - s.b - 90 * u) / items.length - 8 * u), gap = 9 * u;
      let y = Math.max(s.t + 70 * u, (H - (items.length * (bh + gap))) / 2 + 20 * u);
      this.buttons = [backButton(this)].concat(items.map((it) => { const b = Object.assign({ x: (W - bw) / 2, y, w: bw, h: bh }, it); y += bh + gap; return b; }));
    },
    update(dt) { Attract.update(dt); if (this.confirm > 0) this.confirm -= dt; if (this.note) { this.note.t += dt; if (this.note.t > 1.8) this.note = null; } },
    // five taps on the version number switch the FPS meter on or off
    verRect() { const u = G.u; return { x: G.W - G.safe.r - 80 * u, y: G.H - G.safe.b - 34 * u, w: 80 * u, h: 34 * u }; },
    onPointerDown(ptr) {
      if (UI().inRect(this.verRect(), ptr.x, ptr.y)) {
        const now = G.time;
        if (!this.taps || now - this.taps.t0 > 3) this.taps = { n: 0, t0: now };
        if (++this.taps.n >= 5) {
          this.taps = null;
          G.settings.fps = !G.settings.fps; G.saveSettings();
          G.audio.sfx('select');
          this.note = { text: 'FPS METER ' + (G.settings.fps ? 'ON' : 'OFF'), t: 0 };
        }
        return;
      }
      this.menuDown(ptr);
    },
    render(ctx) {
      backdrop(ctx, 0.55);
      header(ctx, 'SETTINGS', G.safe.t + 34 * G.u);
      this.drawButtons(ctx);
      UI().text(ctx, 'v' + G.VERSION, G.W - G.safe.r - 10, G.H - G.safe.b - 12, { size: 11 * G.u, weight: 700, align: 'right', color: '#6a76a0', shadow: false });
      if (this.note) UI().text(ctx, this.note.text, G.W / 2, G.H - G.safe.b - 16 * G.u, { size: 13 * G.u, weight: 900, align: 'center', spacing: 2, color: '#b8ffb0', alpha: Math.min(1, (1.8 - this.note.t) * 3) });
    },
  });

  // ================= HOW TO =================
  G.scenes.howto = simple({
    enter(p) { this.backTo = (p && p.back) || 'title'; this.layout(); G.progress.d.howto = G.progress.d.howto || false; },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const bw = 180 * u, bh = 50 * u;
      this.buttons = [backButton(this), { x: (W - bw) / 2, y: H - s.b - bh - 14 * u, w: bw, h: bh, label: 'RIDE!', primary: true, icon: 'play', action: () => G.scenes.title.go(false) }];
    },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, t = G.sceneTime;
      backdrop(ctx, 0.62);
      header(ctx, 'HOW TO RIDE', s.t + 34 * u);
      const panels = [['TAP', 'jump'], ['HOLD IN THE AIR', 'flip'], ['LAND FLAT', 'land']];
      const top = s.t + 70 * u, bottom = H - s.b - 80 * u;
      const tips = [['gift', 'Collect presents, ride over chimneys'], ['star', 'Grind fences, bounce on snow piles'], ['info', 'Snow slide? Keep your speed up!']];
      if (G.portrait) {
        const ph = (bottom - top - 110 * u) / 3;
        panels.forEach((p, i) => this.panel(ctx, 16 * u, top + i * (ph + 8 * u), W - 32 * u, ph, p, t, i));
        let y = top + 3 * (ph + 8 * u) + 14 * u;
        for (const [ic, tx] of tips) { this.tip(ctx, W / 2, y, ic, tx); y += 30 * u; }
      } else {
        const pw = (W - 32 * u - 16 * u) / 3, ph = Math.min(bottom - top - 100 * u, pw * 0.85);
        panels.forEach((p, i) => this.panel(ctx, 16 * u + i * (pw + 8 * u), top, pw, ph, p, t, i));
        let y = top + ph + 26 * u;
        for (const [ic, tx] of tips) { this.tip(ctx, W / 2, y, ic, tx); y += 28 * u; }
      }
      this.drawButtons(ctx);
    },
    tip(ctx, cx, y, ic, text) {
      const u = G.u;
      const w = UI().measure(ctx, text, 15 * u, 700);
      UI().icon(ctx, ic, cx - w / 2 - 16 * u, y, 9 * u, ic === 'gift' ? '#ff6a7a' : '#ffd34a');
      UI().text(ctx, text, cx - w / 2, y, { size: 15 * u, weight: 700, color: '#e8eeff' });
    },
    // three looping demos: tap = jump over a rock, hold in the air = backflip, land flat (and not on your nose)
    panel(ctx, x, y, w, h, [title, kind], t, idx) {
      const u = G.u;
      UI().panel(ctx, x, y, w, h, 14 * u, 0.7);
      UI().text(ctx, title, x + w / 2, y + 24 * u, { size: 17 * u, weight: 900, align: 'center', spacing: 2, color: '#ffd34a' });
      ctx.save();
      UI().rr(ctx, x + 2, y + 40 * u, w - 4, h - 42 * u, 12 * u); ctx.clip();
      const gy = y + h - 22 * u, ppm = Math.min(w / 6, (h - 62 * u) / 3.6);
      const cx = x + w * 0.42;
      const T = 2.4, k = ((t + idx * 0.3) % T) / T;
      // ground, with snow marks sliding past so it feels like riding
      ctx.fillStyle = '#dfe9ff'; ctx.fillRect(x, gy, w, h);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x, gy, w, 2);
      ctx.fillStyle = 'rgba(120,140,200,0.35)';
      for (let i = 0; i < 8; i++) { const mx = x + ((i * 0.13 - t * 0.9) % 1 + 1) % 1 * w; ctx.fillRect(mx, gy + 6 * u + (i % 3) * 5 * u, 14 * u, 1.5); }
      let jy = 0, ang = 0, finger = null, bad = false, label = null;
      if (kind === 'jump') {
        const rx = x + w * (1.1 - k * 1.2);
        ctx.drawImage(G.art.spr.rocks[0], rx - 0.6 * ppm, gy - 0.75 * ppm, 1.2 * ppm, 0.95 * ppm);
        const jt = (k - 0.3) / 0.36;
        if (jt > 0 && jt < 1) jy = -4 * jt * (1 - jt) * 1.6 * ppm;
        finger = k > 0.26 && k < 0.36 ? 'down' : 'up';
      } else if (kind === 'flip') {
        const jt = (k - 0.12) / 0.7;
        if (jt > 0 && jt < 1) { jy = -4 * jt * (1 - jt) * 2.3 * ppm; ang = -G.smooth((jt - 0.15) / 0.62) * TAU; }
        finger = jt > 0.12 && jt < 0.7 ? 'hold' : jt > 0 && jt < 0.05 ? 'down' : 'up';
      } else {
        const good = k < 0.5, kk = good ? k / 0.5 : (k - 0.5) / 0.5;
        const jt = kk / 0.6;
        if (jt < 1) { jy = -(1 - jt * jt) * 1.8 * ppm; ang = good ? 0 : 0.9 * jt; }
        else { jy = 0; ang = good ? 0 : 1.6; bad = !good; }
        label = good ? 'ok' : 'bad';
      }
      ctx.save(); ctx.translate(cx, gy + jy); ctx.rotate(ang); ctx.scale(ppm, ppm);
      G.render.drawSled(ctx, G.progress.d.equip.sled);
      G.render.drawNisse(ctx, { crouch: finger === 'hold' ? 1 : 0.1, arms: finger === 'hold' ? 'tuck' : 'hold', eq: G.progress.d.equip, pom: Math.sin(t * 5) * 0.3, t, crash: bad });
      ctx.restore();
      if (label) {
        const lx = x + w * 0.8, ly = y + h * 0.45;
        ctx.beginPath(); ctx.arc(lx, ly, 16 * u, 0, TAU); ctx.fillStyle = label === 'ok' ? '#3ad07a' : '#e0404a'; ctx.fill();
        if (label === 'ok') UI().icon(ctx, 'check', lx, ly, 9 * u, '#fff');
        else { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(lx - 6 * u, ly - 6 * u); ctx.lineTo(lx + 6 * u, ly + 6 * u); ctx.moveTo(lx + 6 * u, ly - 6 * u); ctx.lineTo(lx - 6 * u, ly + 6 * u); ctx.stroke(); }
      }
      ctx.restore();
      if (finger) G.scenes.game.drawFinger(ctx, x + w * 0.82, y + h * 0.42, finger === 'hold' ? 'hold' : finger === 'down' ? 'hold' : 'none', t);
    },
  });

  // ================= CREDITS =================
  G.scenes.credits = simple({
    enter() { this.backTo = 'settings'; this.layout(); this.scroll = 0; },
    layout() { this.buttons = [backButton(this, 'settings')]; },
    onWheel(d) { this.scroll += d * 0.4; },
    update(dt) { Attract.update(dt); this.scroll += dt * 22 * G.u; },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H;
      backdrop(ctx, 0.6);
      const lines = [
        [UI().LOGO, 34, '#ffffff'], ['', 10],
        ['A sled ride on Christmas Eve', 16, '#cfe0ff'], ['from Skistua and Gråkallen, through Bymarka,', 16, '#cfe0ff'], ['past Theisendammen and Byåsen,', 16, '#cfe0ff'], ['down to Bakklandet and the cathedral.', 16, '#cfe0ff'], ['', 24],
        ['MADE BY', 12, '#a8b4e0'], ['Claude', 22, '#ffffff'], ['for door 3 of the calendar, December 2026', 14, '#cfe0ff'], ['', 24],
        ['EVERYTHING ON SCREEN', 12, '#a8b4e0'], ['is painted by code while you play —', 16, '#cfe0ff'], ['no images, no samples, no fonts to download.', 16, '#cfe0ff'], ['', 24],
        ['GRAPHICS', 12, '#a8b4e0'], ['AUTO in Settings adapts to your device.', 16, '#cfe0ff'], ['Tap the version number there five times', 16, '#cfe0ff'], ['for a frame-rate meter.', 16, '#cfe0ff'], ['', 24],
        ['MUSIC', 12, '#a8b4e0'], ['"Kjelkenatt" — an original tune', 16, '#cfe0ff'], ['that grows with your speed', 16, '#cfe0ff'], ['', 24],
        ['THANKS FOR RIDING', 12, '#a8b4e0'], [KAL.t('God jul!', 'Merry Christmas!'), 30, '#ffd34a'],
      ];
      let y = H * 0.75 - this.scroll;
      const total = lines.reduce((a, l) => a + l[1] * u * 1.6, 0);
      if (y + total < H * 0.15) this.scroll = 0;
      for (const [txt, sz, col] of lines) {
        if (txt && y > -40 && y < H + 40) {
          const a = G.clamp(Math.min((y - H * 0.08) / (H * 0.12), (H * 0.95 - y) / (H * 0.12)), 0, 1);
          UI().text(ctx, txt, W / 2, y, { size: sz * u, weight: sz > 20 ? 900 : 700, align: 'center', color: col, alpha: a, spacing: sz <= 12 ? 3 : 0 });
        }
        y += sz * u * 1.6;
      }
      this.drawButtons(ctx);
    },
  });
})();
