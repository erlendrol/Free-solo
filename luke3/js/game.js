'use strict';
/* The ride: world + renderer + HUD, event feedback (sound, particles, pop-up words, haptics), first-run hints,
   mission toasts, pause, continue after an interruption, and the results screen with one-tap restart. */
(function () {
  const G = window.G;
  const UI = () => G.ui;
  const TAU = Math.PI * 2;
  const FLIP_NAMES = ['', 'BACKFLIP', 'DOUBLE BACKFLIP', 'TRIPLE BACKFLIP', 'QUADRUPLE BACKFLIP'];
  const CAUSES = { landing: 'Wipeout!', rock: 'Hit a rock!', log: 'Tripped on a log!', ravine: 'Into the ravine!', wall: 'Into the ravine!', avalanche: 'Caught by the snow slide!', rail: 'Fell off the rail!' };

  const S = (G.scenes.game = G.menuScene({
    enter(p) {
      const cont = p.cont || null;
      const seed = cont ? cont.seed : p.seed != null ? p.seed : (Math.random() * 4294967295) >>> 0;
      this.world = new G.World(seed);
      if (cont) this.world.restoreAt(cont);
      G.render.reset(this.world);
      G.progress.startRun();
      this.state = cont ? 'ready' : 'play';
      this.paused = false;
      this.pops = [];
      this.toasts = [];
      this.banner = cont ? null : { text: G.zoneAt(this.world.r.x).name, sub: 'CHRISTMAS EVE', t: 0 };
      this.results = null;
      this.overT = 0;
      this.saveT = 0;
      this.checkT = 0;
      this.flipSeen = 0;
      this.holdPtrs = new Set();
      this.keyHold = false;
      this.recordShown = false;
      this.best = G.progress.d.best.dist;
      this.tut = G.progress.d.howto ? null : { step: 0, t: 0, flips: 0, present: false };
      this.speedS = 10;
      this.emptyHints = 0;
      G.audio.ensureSong(G.music.main);
      G.audio.setIntensity(0.1);
      G.wakeLock.acquire();
      this.layout();
    },
    exit() { G.audio.quiet(); G.wakeLock.release(); },
    onResize() { this.layout(); },

    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const pb = 46 * u;
      this.pauseBtn = { x: W - s.r - pb - 10 * u, y: s.t + 10 * u, w: pb, h: pb, icon: 'pause', round: true, action: () => this.pause() };
      this.buttons = [];
      if (this.paused) {
        const bw = Math.min(300 * u, W - 40), bh = 50 * u, x = (W - bw) / 2;
        const items = [
          { label: 'RESUME', primary: true, icon: 'play', action: () => this.resume() },
          { label: 'RESTART', icon: 'restart', action: () => this.restart() },
          { label: () => 'MUSIC: ' + (G.settings.music ? 'ON' : 'OFF'), icon: 'music', on: () => G.settings.music, action: () => { G.settings.music = !G.settings.music; G.saveSettings(); G.audio.applyVolumes(); } },
          { label: () => 'SOUND: ' + (G.settings.sfx ? 'ON' : 'OFF'), icon: 'sound', action: () => { G.settings.sfx = !G.settings.sfx; G.saveSettings(); G.audio.applyVolumes(); } },
          { label: 'MENU', icon: 'back', sfx: 'back', action: () => this.toMenu() },
        ];
        const gap = 10 * u, tot = items.length * bh + (items.length - 1) * gap;
        let y = Math.max(s.t + 70 * u, (H - tot) / 2 + 20 * u);
        this.buttons = items.map((it) => { const b = Object.assign({ x, y, w: bw, h: bh }, it); y += bh + gap; return b; });
        this.panelR = { x: x - 18 * u, y: this.buttons[0].y - 60 * u, w: bw + 36 * u, h: tot + 78 * u };
      } else if (this.state === 'over' && this.results) {
        const L = this.resultsLayout();
        this.buttons = L.buttons;
      }
    },

    // ---------- state changes ----------
    pause() {
      if (this.state !== 'play' || this.paused) return;
      this.paused = true;
      this.releaseHold();
      G.audio.quiet();
      this.saveRun();
      G.log('pause');
      this.layout();
    },
    resume() {
      this.paused = false;
      this.state = 'play';
      this.layout();
    },
    restart() {
      G.store.del('run');
      if (this.world && !this.world.over && this.world.stats.dist > 30) G.progress.finishRun(this.world.stats);
      G.setScene('game', {});
    },
    toMenu() {
      if (this.state === 'play' || this.state === 'ready') this.saveRun();
      G.setScene('title');
    },
    saveRun() {
      const w = this.world;
      if (!w || w.over || w.r.mode === 'crash' || this.state === 'over') return;
      if (w.stats.dist < 20) return;
      G.store.set('run', w.snapshot());
    },
    releaseHold() { this.holdPtrs.clear(); this.keyHold = false; if (this.world) this.world.release(); },
    onHide() { if (this.state === 'play' && !this.paused) this.pause(); else this.saveRun(); },
    onBack() {
      if (this.state === 'over') { G.setScene('title'); return; }
      if (this.state === 'ready') { this.toMenu(); return; }
      if (this.paused) this.resume(); else this.pause();
    },

    // ---------- input ----------
    onPointerDown(ptr) {
      if (this.paused || this.state === 'over') { this.menuDown(ptr); ptr.menu = true; return; }
      if (this.state === 'ready') { ptr.menu = true; ptr.go = true; return; }
      if (UI().inRect({ x: this.pauseBtn.x - 10, y: this.pauseBtn.y - 10, w: this.pauseBtn.w + 20, h: this.pauseBtn.h + 20 }, ptr.x, ptr.y)) { ptr.menu = true; ptr.pause = true; return; }
      this.holdPtrs.add(ptr.id);
      this.world.press();
    },
    onPointerUp(ptr, cancel) {
      if (ptr.pause) { if (!cancel) { G.audio.sfx('select'); this.pause(); } return; }
      if (ptr.go) { if (!cancel) this.resume(); return; }
      if (ptr.menu) {
        const hit = this.menuUp(ptr, cancel);
        if (!hit && !cancel && this.state === 'over' && this.overT > 0.8 && !this.levelShow) this.restart();
        if (!hit && !cancel && this.levelShow && this.overT > 0.6) { this.levelShow = false; this.layout(); }
        return;
      }
      this.holdPtrs.delete(ptr.id);
      if (!this.holdPtrs.size && !this.keyHold) this.world.release();
    },
    onKey(code, down) {
      if ((code === 'KeyP' || code === 'Escape') && down) {
        if (this.state === 'over') { if (code === 'Escape') G.setScene('title'); return; }
        if (this.state === 'ready') { this.resume(); return; }
        if (this.paused) this.resume(); else this.pause();
        return;
      }
      if (this.paused || this.state === 'over') {
        if (this.menuKey(code, down)) return;
        if (down && G.input.isAction(code) && this.state === 'over' && this.overT > 0.8) { if (this.levelShow) { this.levelShow = false; this.layout(); } else this.restart(); }
        return;
      }
      if (!G.input.isAction(code)) return;
      if (this.state === 'ready') { if (down) this.resume(); return; }
      if (down) { this.keyHold = true; this.world.press(); }
      else { this.keyHold = false; if (!this.holdPtrs.size) this.world.release(); }
    },

    // ---------- update ----------
    update(dt) {
      const w = this.world;
      if (this.state === 'over') {
        this.overT += dt;
        G.render.update(dt * 0.3, w);
        this.updatePops(dt);
        return;
      }
      if (this.paused || this.state === 'ready') return;
      w.update(dt);
      for (const e of w.events) this.onEvent(e);
      w.events.length = 0;
      G.render.update(dt, w);
      if (G.render.tramDing) { G.render.tramDing = false; G.audio.sfx('tram'); }
      this.updatePops(dt);
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 3.2) this.banner = null; }
      const r = w.r;
      // spin whooshes each time a full turn comes round
      if (r.mode === 'air') { const n = Math.floor((r.rot + 0.4) / TAU); if (n > this.flipSeen) { this.flipSeen = n; G.audio.sfx('spin'); } } else this.flipSeen = 0;
      // music builds with speed and flow
      const sp = Math.hypot(r.vx, r.vy);
      this.speedS += (sp - this.speedS) * Math.min(1, dt * 0.8);
      const inten = r.mode === 'crash' ? 0.1 : G.clamp((this.speedS - 9) / 14, 0, 1) * 0.85 + Math.min(w.combo, 6) * 0.04;
      G.audio.setIntensity(inten);
      const T = w.t;
      const av = w.av && !w.av.done ? G.clamp(1 - (r.x - w.av.x) / 70, 0, 1) : 0;
      if (r.mode === 'crash') G.audio.ride(0, 0, false, av * 0.5, false);
      else G.audio.ride(r.mode === 'ground' ? G.clamp((r.s - 5) / 20, 0, 1) : 0, r.mode === 'air' ? G.clamp(sp / 28, 0, 1) : 0, r.mode === 'grind' || r.ridge, av, r.mode === 'ground' && T.surf(r.x) === 'ice');
      // missions
      this.checkT -= dt;
      if (this.checkT <= 0) {
        this.checkT = 0.25;
        const done = G.progress.check(w.stats);
        const st = G.progress.status(w.stats);
        for (const i of done) { this.toasts.push({ text: st[i].text, t: 0 }); G.audio.sfx('mission'); G.vibrate([20, 40, 20]); G.render.burst(r.x + 3, r.y - 4, 'confetti', 30); }
      }
      for (const t of this.toasts) t.t += dt;
      while (this.toasts.length && this.toasts[0].t > 3.2) this.toasts.shift();
      // new record
      if (!this.recordShown && this.best > 100 && r.x > this.best) { this.recordShown = true; this.pop('NEW RECORD!', null, '#ffd34a', 1.3); G.audio.sfx('record'); }
      // tutorial
      if (this.tut) this.updateTut(dt);
      // keep a snapshot for "continue"
      this.saveT += dt;
      if (this.saveT > 2) { this.saveT = 0; this.saveRun(); }
      if (w.over) this.finish();
    },

    updateTut(dt) {
      const tu = this.tut, r = this.world.r;
      tu.t += dt;
      if (tu.step === 0 && this.world.stats.jumps > 0) { tu.step = 1; tu.t = 0; }
      if (tu.step === 1 && r.mode === 'air' && r.airT > 0.15) {
        const pth = this.world.t.path(r.x, r.y, r.vx, r.vy, 3);
        if (pth.end === 'land' && pth.t > 0.9) { tu.step = 2; tu.t = 0; }
      }
      if (tu.step === 2 && r.mode !== 'air') { tu.step = tu.flips > 0 ? 3 : 1; tu.t = 0; }
      if (tu.step === 3 && tu.t > 2.5) { tu.step = 4; tu.t = 0; }
    },

    finish() {
      this.state = 'over';
      this.overT = 0;
      G.store.del('run');
      const w = this.world;
      this.results = G.progress.finishRun(w.stats);
      if (this.tut && this.tut.flips > 0) { G.progress.d.howto = true; G.progress.save(); }
      this.levelShow = !!this.results.levelUp;
      if (this.levelShow) { G.audio.sfx('levelup'); G.render.burst(w.r.x + 4, w.r.y - 5, 'confetti', 60); }
      else if (this.results.best.dist || this.results.best.score) G.audio.sfx('record');
      G.audio.quiet();
      G.audio.fadeOutSong(1.5);
      setTimeout(() => { if (G.sceneName === 'game' && this.state === 'over') G.audio.playSong(G.music.over); }, 1200);
      G.log('run over ' + Math.round(w.stats.dist) + ' m ' + w.stats.score + ' (' + (w.crash && w.crash.cause) + ')');
      this.layout();
    },

    // ---------- feedback ----------
    pop(text, sub, color, size, x, y) {
      const r = this.world.r;
      this.pops.push({ text, sub, color: color || '#ffffff', size: size || 1, x: x != null ? x : r.x, y: y != null ? y : r.y - 1.8, t: 0, life: 1.4 });
      if (this.pops.length > 6) this.pops.shift();
    },
    updatePops(dt) { for (const p of this.pops) p.t += dt; this.pops = this.pops.filter((p) => p.t < p.life); },
    panOf(x) { const c = G.render.cam; return G.clamp(((x - c.x) * c.ppm + c.ax * G.W) / G.W, 0, 0.999); },
    onEvent(e) {
      const R = G.render, w = this.world, r = w.r, A = G.audio;
      const u = this.panOf(e.x);
      switch (e.type) {
        case 'jump':
          A.sfx('jump', u);
          R.spray(r.x - 0.3, r.y, 6, -2, -2, 3, 0.1, 0.6, 'snow');
          break;
        case 'land': {
          const imp = G.clamp((e.impact || 4) / 12, 0.2, 1);
          if (!e.soft && !e.rail) A.sfx('land', u, imp);
          R.spray(r.x, r.y, 8 + Math.round(imp * 14), r.vx * 0.15, -3, 4 + imp * 3, 0.12, 0.8, 'snow');
          if (imp > 0.7) R.kick(0.6);
          if (e.flips) {
            A.sfx('trick', u, e.flips);
            const name = FLIP_NAMES[e.flips] || e.flips + 'x BACKFLIP';
            this.pop(name + '!', '+' + G.fmtNum(e.pts) + (e.combo > 1 ? '  ×' + e.combo : ''), '#ffd34a', 1 + e.flips * 0.12);
            G.vibrate(15);
            if (this.tut) this.tut.flips++;
          }
          if (e.q === 'perfect') { A.sfx('perfect', u); if (!e.flips && e.air > 0.6) this.pop('PERFECT', null, '#a8f0ff', 0.8); }
          else if (e.q === 'sketchy') this.pop('WOBBLY', null, '#b8c0e0', 0.75);
          break;
        }
        case 'touch': A.sfx('touch', u, (e.impact || 2) / 8); break;
        case 'star': A.sfx('star', u, e.chain); R.burst(e.ix, e.iy, 'star', 6); break;
        case 'present':
          A.sfx('present', u); R.burst(e.ix, e.iy, 'present');
          this.pop('PRESENT', 'carrying ' + e.carry, '#ff9aa8', 0.8);
          if (this.tut && !this.tut.present) { this.tut.present = true; this.tutMsg = { text: 'Ride over a chimney to deliver it!', t: 0 }; }
          break;
        case 'deliver':
          A.sfx('deliver', u); R.burst(e.cx, e.cy - 0.3, 'deliver'); G.vibrate(25);
          this.pop(e.flipping ? 'FLIP DELIVERY!' : 'DELIVERED!', '+' + G.fmtNum(e.pts) + (e.combo > 1 ? '  ×' + e.combo : ''), '#7dffb0', 1.05, e.cx, e.cy - 1.5);
          break;
        case 'chimneyEmpty':
          if (this.emptyHints++ < 3) this.pop('NO PRESENTS', 'collect some first', '#b8c0e0', 0.7, e.cx, e.cy - 1.2);
          A.sfx('empty', u);
          break;
        case 'grindStart': A.sfx('grind', u); break;
        case 'grindEnd': this.pop(e.kind === 'ridge' ? 'RIDGE RIDE' : 'GRIND', Math.round(e.len) + ' m  +' + G.fmtNum(e.pts), '#ffc27a', 0.9); break;
        case 'bounce': A.sfx('bounce', u); R.spray(r.x, r.y + 0.2, 16, 0, -5, 5, 0.14, 0.8, 'snow'); this.pop('BOUNCE', e.combo > 1 ? '×' + e.combo : null, '#c8e0ff', 0.8); break;
        case 'hop': A.sfx('hop', u); break;
        case 'bail': this.pop('PHEW!', null, '#b8c0e0', 0.8); break;
        case 'crash':
          A.sfx('crash', u); R.kick(1.4); G.vibrate([50, 40, 90]);
          R.spray(r.x, r.y, 40, r.vx * 0.2, -4, 7, 0.16, 1.2, 'snow');
          break;
        case 'comboEnd': if (e.n >= 3) this.pop('COMBO ×' + e.n, '+' + G.fmtNum(e.pts), '#ffffff', 1.15); break;
        case 'zone': this.banner = { text: e.name, sub: null, t: 0 }; break;
        case 'avalanche':
          if (e.phase === 'start') { A.sfx('avalanche'); this.banner = { text: 'SNØSKRED!', sub: 'keep your speed up', t: 0, warn: true }; G.vibrate([30, 60, 30]); }
          else { A.sfx('outrun', u); this.pop('OUTRAN THE SNOW SLIDE!', '+' + e.pts, '#7dffb0', 1); }
          break;
        default: break;
      }
    },

    // ---------- drawing ----------
    render(ctx) {
      const w = this.world, u = G.u, W = G.W, H = G.H;
      G.render.draw(ctx, w);
      this.drawBestFlag(ctx);
      this.drawPops(ctx);
      if (this.state === 'over') { this.drawResults(ctx); return; }
      this.drawHud(ctx);
      if (this.tut && !this.paused && this.state === 'play') this.drawTut(ctx);
      if (this.paused) {
        UI().dim(ctx, 0.55);
        const p = this.panelR;
        UI().panel(ctx, p.x, p.y, p.w, p.h);
        UI().text(ctx, 'PAUSED', W / 2, p.y + 32 * u, { size: 26 * u, weight: 900, align: 'center', spacing: 3 });
        this.drawButtons(ctx);
      } else if (this.state === 'ready') {
        UI().dim(ctx, 0.35);
        const a = 0.75 + 0.25 * Math.sin(G.sceneTime * 4);
        UI().text(ctx, 'TAP TO CONTINUE', W / 2, H * 0.42, { size: 30 * u, weight: 900, align: 'center', spacing: 2, alpha: a });
        UI().text(ctx, G.fmtNum(w.stats.dist) + ' m  ·  ' + G.fmtNum(w.score) + ' points', W / 2, H * 0.42 + 40 * u, { size: 16 * u, weight: 700, align: 'center', color: '#c8d4ff' });
      }
    },
    drawBestFlag(ctx) {
      const b = this.best;
      if (b < 50) return;
      const T = this.world.t, gy = T.h(b);
      if (!isFinite(gy)) return;
      const [sx, sy] = G.render.toS(b, gy), ppm = G.render.cam.ppm;
      if (sx < -50 || sx > G.W + 50) return;
      ctx.strokeStyle = '#e8e8f0'; ctx.lineWidth = Math.max(1.5, 0.06 * ppm);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 2.6 * ppm); ctx.stroke();
      ctx.fillStyle = '#ffd34a';
      const wv = Math.sin(G.time * 5) * 0.1;
      ctx.beginPath(); ctx.moveTo(sx, sy - 2.6 * ppm); ctx.lineTo(sx + (1.3 + wv) * ppm, sy - 2.3 * ppm); ctx.lineTo(sx, sy - 2.0 * ppm); ctx.fill();
      UI().text(ctx, 'BEST', sx + 0.15 * ppm, sy - 2.95 * ppm, { size: Math.max(10, 0.42 * ppm), weight: 900, color: '#ffd34a' });
    },
    drawPops(ctx) {
      const u = G.u;
      let stack = 0;
      for (let i = this.pops.length - 1; i >= 0; i--) {
        const p = this.pops[i];
        const k = p.t / p.life;
        const [sx, sy0] = G.render.toS(p.x, p.y);
        const sy = Math.max(G.safe.t + 120 * u + stack * 34 * u, sy0 - k * 40 * u - stack * 34 * u * p.size);
        stack++;
        const a = k < 0.1 ? k / 0.1 : 1 - G.smooth((k - 0.6) / 0.4);
        const sc = 1 + (k < 0.12 ? (0.12 - k) * 3 : 0);
        const size = 20 * u * p.size * sc;
        const x = G.clamp(sx, 120 * u, G.W - 120 * u);
        if (sy < G.safe.t + 110 * u) continue;
        UI().text(ctx, p.text, x, sy, { size, weight: 900, align: 'center', color: p.color, alpha: a, spacing: 1, sd: 2 });
        if (p.sub) UI().text(ctx, p.sub, x, sy + size * 0.85, { size: size * 0.55, weight: 800, align: 'center', color: '#ffffff', alpha: a });
      }
    },
    drawHud(ctx) {
      const w = this.world, u = G.u, s = G.safe, W = G.W;
      const x = s.l + 16 * u, y = s.t + 14 * u;
      UI().text(ctx, G.fmtNum(w.stats.dist), x, y + 16 * u, { size: 34 * u, weight: 900, spacing: 1, sd: 2 });
      const dw = UI().measure(ctx, G.fmtNum(w.stats.dist), 34 * u, 900) + 2;
      UI().text(ctx, 'm', x + dw + 4 * u, y + 22 * u, { size: 17 * u, weight: 800, color: '#c8d4ff' });
      UI().text(ctx, G.fmtNum(w.score), x, y + 48 * u, { size: 17 * u, weight: 800, color: '#ffe08a' });
      if (w.carry > 0) {
        const sw = UI().measure(ctx, G.fmtNum(w.score), 17 * u, 800);
        const gx = x + sw + 24 * u, gy = y + 47 * u;
        ctx.drawImage(G.art.spr.present[0], gx - 15 * u, gy - 16 * u, 30 * u, 30 * u);
        UI().text(ctx, '×' + w.carry, gx + 13 * u, gy + 2 * u, { size: 16 * u, weight: 900 });
      }
      // combo
      if (w.combo >= 2) {
        const pulse = 1 + Math.max(0, 0.25 - w.comboT) * 0.6;
        UI().text(ctx, '×' + w.combo, W / 2, s.t + 34 * u, { size: 34 * u * pulse, weight: 900, align: 'center', color: '#ffd34a', sd: 2 });
        UI().text(ctx, 'COMBO  ' + G.fmtNum(w.comboPts), W / 2, s.t + 62 * u, { size: 13 * u, weight: 800, align: 'center', spacing: 1.5, color: '#fff2c0' });
      }
      // pause
      const pb = this.pauseBtn;
      ctx.save(); ctx.globalAlpha = 0.85; UI().button(ctx, pb, false, false); ctx.restore();
      // zone banner / warning
      if (this.banner) {
        const b = this.banner, a = b.t < 0.4 ? b.t / 0.4 : 1 - G.smooth((b.t - 2.4) / 0.8);
        const by = G.H * (G.portrait ? 0.2 : 0.24);
        UI().text(ctx, b.text, W / 2, by, { size: (b.warn ? 34 : 30) * u, weight: 900, align: 'center', spacing: 6, color: b.warn ? '#ff9a8a' : '#ffffff', alpha: a, sd: 2 });
        if (b.sub) UI().text(ctx, b.sub.toUpperCase(), W / 2, by + 30 * u, { size: 13 * u, weight: 800, align: 'center', spacing: 4, color: '#c8d4ff', alpha: a });
      }
      // snow slide arrow at the left edge while it is close
      const av = w.av;
      if (av && !av.done) {
        const gap = w.r.x - av.x;
        if (gap < 45) {
          const a = G.clamp(1 - gap / 45, 0.25, 1) * (0.6 + 0.4 * Math.sin(G.time * 10));
          UI().text(ctx, '« ' + Math.max(0, Math.round(gap)) + ' m', s.l + 14 * u, G.H * 0.5, { size: 18 * u, weight: 900, color: '#ffffff', alpha: a });
        }
      }
      // mission toasts
      let ty = s.t + (G.portrait ? (w.combo >= 2 ? 96 : 74) : (w.combo >= 2 ? 86 : 16)) * u;
      for (const t of this.toasts) {
        const k = t.t < 0.3 ? t.t / 0.3 : t.t > 2.8 ? 1 - (t.t - 2.8) / 0.4 : 1;
        const tw = Math.min(W - 40 * u, UI().measure(ctx, t.text, 16 * u, 800) + 90 * u), th = 46 * u;
        const tx = (W - tw) / 2, yy = ty - (1 - k) * 60 * u;
        ctx.save(); ctx.globalAlpha = Math.max(0, k);
        UI().panel(ctx, tx, yy, tw, th, th / 2, 0.85);
        ctx.beginPath(); ctx.arc(tx + th / 2, yy + th / 2, th * 0.32, 0, TAU); ctx.fillStyle = '#3ad07a'; ctx.fill();
        UI().icon(ctx, 'check', tx + th / 2, yy + th / 2, th * 0.2, '#ffffff');
        UI().text(ctx, 'MISSION COMPLETE', tx + th, yy + th * 0.3, { size: 10 * u, weight: 900, spacing: 2, color: '#7dffb0', shadow: false });
        const fs = UI().fitSize(ctx, t.text, 16 * u, tw - th - 16 * u, 800);
        UI().text(ctx, t.text, tx + th, yy + th * 0.66, { size: fs, weight: 800, shadow: false });
        ctx.restore();
        ty += th + 8 * u;
      }
    },
    drawTut(ctx) {
      const tu = this.tut, u = G.u, W = G.W, H = G.H;
      let text = null, mode = null;
      if (tu.step === 0 && tu.t > 0.6) { text = 'TAP TO JUMP'; mode = 'tap'; }
      else if (tu.step === 2) { text = 'HOLD TO BACKFLIP'; mode = 'hold'; }
      else if (tu.step === 1 && tu.t > 4 && tu.t < 9) { text = 'Hold in the air to flip, let go to land'; mode = null; }
      else if (tu.step === 3) { text = 'NICE! LAND FLAT FOR SPEED'; mode = null; }
      if (this.tutMsg) { this.tutMsg.t += 1 / 60; if (this.tutMsg.t > 3.2) this.tutMsg = null; else if (!text) { text = this.tutMsg.text; mode = null; } }
      if (!text) return;
      const y = H * (G.portrait ? 0.72 : 0.78);
      UI().text(ctx, text, W / 2, y, { size: 22 * u, weight: 900, align: 'center', spacing: 2, sd: 2 });
      if (mode) this.drawFinger(ctx, W / 2, y + 44 * u, mode, G.sceneTime);
    },
    // a touch marker: a dot that presses in with a ripple (tap), or stays pressed with a filling ring (hold)
    drawFinger(ctx, x, y, mode, t) {
      const u = G.u;
      if (mode === 'none') { ctx.beginPath(); ctx.arc(x, y, 13 * u, 0, TAU); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke(); return; }
      const ph = (t * 1.6) % 1;
      const down = mode === 'hold' || ph < 0.3;
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, (down ? 11 : 13) * u, 0, TAU);
      ctx.fillStyle = down ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.4)'; ctx.fill();
      if (mode === 'hold') {
        ctx.beginPath(); ctx.arc(x, y, 20 * u, -Math.PI / 2, -Math.PI / 2 + ((t * 0.9) % 1) * TAU);
        ctx.strokeStyle = '#ffd34a'; ctx.lineWidth = 4 * u; ctx.lineCap = 'round'; ctx.stroke();
      } else if (ph < 0.6) {
        ctx.beginPath(); ctx.arc(x, y, (13 + ph * 40) * u, 0, TAU);
        ctx.strokeStyle = `rgba(255,255,255,${(0.7 - ph).toFixed(2)})`; ctx.lineWidth = 2.5 * u; ctx.stroke();
      }
      ctx.restore();
    },

    // ---------- results ----------
    resultsLayout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const pw = Math.min(560 * u, W - 24), x = (W - pw) / 2;
      const ph = Math.min(H - s.t - s.b - 24, 430 * u);
      const y = Math.max(s.t + 12, (H - ph) / 2);
      const bh = 52 * u, gap = 10 * u;
      const bw2 = (pw - 48 * u - gap) / 2;
      const by = y + ph - bh - 18 * u;
      const buttons = [
        { x: x + 24 * u, y: by, w: bw2, h: bh, label: 'MENU', icon: 'back', sfx: 'back', action: () => G.setScene('title') },
        { x: x + 24 * u + bw2 + gap, y: by, w: bw2, h: bh, label: 'RIDE AGAIN', icon: 'restart', primary: true, action: () => this.restart() },
      ];
      if (this.levelShow) {
        const r = this.results.levelUp;
        if (r && r.unlocks.length) buttons.unshift({ x: x + 24 * u, y: by - bh - gap, w: pw - 48 * u, h: bh, label: 'TRY IT ON', icon: 'hat', action: () => G.setScene('wardrobe', { back: 'title' }) });
      }
      return { x, y, w: pw, h: ph, buttons };
    },
    drawResults(ctx) {
      const u = G.u, W = G.W, res = this.results, w = this.world;
      const k = G.smooth(this.overT / 0.4);
      UI().dim(ctx, 0.45 * k);
      const L = this.resultsLayout();
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(0, (1 - k) * 30 * u);
      UI().panel(ctx, L.x, L.y, L.w, L.h, 18 * u, 0.82);
      const cx = W / 2;
      let y = L.y + 34 * u;
      if (this.levelShow) {
        const lu = res.levelUp;
        UI().text(ctx, 'NEW RANK!', cx, y, { size: 30 * u, weight: 900, align: 'center', spacing: 3, color: '#ffd34a' });
        y += 34 * u;
        UI().text(ctx, 'LEVEL ' + lu.to + '  ·  ' + lu.rank, cx, y, { size: 18 * u, weight: 800, align: 'center', spacing: 1 });
        y += 40 * u;
        if (lu.unlocks.length) {
          UI().text(ctx, 'UNLOCKED', cx, y, { size: 12 * u, weight: 900, align: 'center', spacing: 3, color: '#a8f0ff' });
          y += 26 * u;
          for (const it of lu.unlocks) { UI().text(ctx, G.CAT_NAMES[it.cat] + ':  ' + it.name, cx, y, { size: 20 * u, weight: 900, align: 'center' }); y += 28 * u; }
          // a preview wearing the new things
          const eq = Object.assign({}, G.progress.d.equip);
          for (const it of lu.unlocks) eq[it.cat] = it.id;
          this.drawPreview(ctx, cx + 10 * u, Math.min(y + 60 * u, L.y + L.h - 150 * u), 46 * u * Math.min(1.3, L.h / (400 * u)), eq);
        } else {
          UI().text(ctx, 'Three new missions are waiting.', cx, y, { size: 16 * u, weight: 700, align: 'center', color: '#c8d4ff' });
        }
        ctx.restore();
        this.drawButtons(ctx);
        return;
      }
      UI().text(ctx, CAUSES[w.crash && w.crash.cause] || 'Run over', cx, y, { size: 24 * u, weight: 900, align: 'center', spacing: 1 });
      y += 44 * u;
      const colW = (L.w - 48 * u) / 2;
      const stat = (label, val, best, x) => {
        UI().text(ctx, label, x, y, { size: 11 * u, weight: 900, align: 'center', spacing: 2.5, color: '#a8b4e0' });
        UI().text(ctx, val, x, y + 28 * u, { size: 30 * u, weight: 900, align: 'center' });
        if (best) UI().text(ctx, 'NEW BEST!', x, y + 54 * u, { size: 12 * u, weight: 900, align: 'center', spacing: 1.5, color: '#ffd34a' });
      };
      stat('DISTANCE', G.fmtNum(w.stats.dist) + ' m', res.best.dist, L.x + 24 * u + colW / 2);
      stat('SCORE', G.fmtNum(w.stats.score), res.best.score, L.x + 24 * u + colW * 1.5);
      y += 78 * u;
      // missions
      const st = G.progress.status(w.stats);
      UI().text(ctx, 'MISSIONS  ·  LEVEL ' + G.progress.level + '  ' + G.progress.rank(), L.x + 24 * u, y, { size: 11 * u, weight: 900, spacing: 1.5, color: '#a8b4e0' });
      y += 22 * u;
      const rowH = Math.min(40 * u, (L.y + L.h - 90 * u - y) / 3);
      for (let i = 0; i < 3; i++) {
        const m = st[i], just = res.completed.indexOf(i) >= 0;
        this.missionRow(ctx, L.x + 24 * u, y, L.w - 48 * u, rowH - 6 * u, m, just);
        y += rowH;
      }
      const s2 = w.stats;
      const pl = (n, a, b) => n + ' ' + (n === 1 ? a : b);
      const line = `${s2.delivered} delivered  \u00b7  ${pl(s2.flips, 'flip', 'flips')}  \u00b7  best combo \u00d7${s2.maxCombo}  \u00b7  ${pl(s2.stars, 'star', 'stars')}`;
      if (L.y + L.h - 80 * u - y > 18 * u) UI().text(ctx, line, cx, y + 8 * u, { size: UI().fitSize(ctx, line, 13 * u, L.w - 48 * u, 700), weight: 700, align: 'center', color: '#a8b4e0', shadow: false });
      ctx.restore();
      if (this.overT > 0.8) {
        const a = 0.5 + 0.5 * Math.sin(this.overT * 4);
        UI().text(ctx, 'tap anywhere to ride again', cx, L.y + L.h + 16 * u > G.H - 10 ? L.y - 14 * u : L.y + L.h + 16 * u, { size: 13 * u, weight: 700, align: 'center', color: '#c8d4ff', alpha: a });
      }
      this.drawButtons(ctx);
    },
    missionRow(ctx, x, y, w, h, m, just) {
      const u = G.u;
      UI().rr(ctx, x, y, w, h, h / 2);
      ctx.fillStyle = m.done ? (just ? 'rgba(60,200,120,0.35)' : 'rgba(60,200,120,0.18)') : 'rgba(255,255,255,0.06)'; ctx.fill();
      if (!m.done && m.frac > 0) {
        UI().rr(ctx, x, y, Math.max(h, w * m.frac), h, h / 2); ctx.fillStyle = 'rgba(120,160,255,0.22)'; ctx.fill();
      }
      const cx = x + h / 2, cy = y + h / 2;
      ctx.beginPath(); ctx.arc(cx, cy, h * 0.32, 0, TAU);
      if (m.done) { ctx.fillStyle = '#3ad07a'; ctx.fill(); UI().icon(ctx, 'check', cx, cy, h * 0.2, '#ffffff'); }
      else { ctx.strokeStyle = 'rgba(200,215,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke(); }
      const prog = m.done ? '' : m.n > 1 ? `${G.fmtNum(Math.floor(m.value))}/${G.fmtNum(m.n)}` : '';
      const pw = prog ? UI().measure(ctx, prog, 13 * u, 800) + 14 * u : 0;
      const fs = UI().fitSize(ctx, m.text, 15 * u, w - h - pw - 10 * u, 700);
      UI().text(ctx, m.text, x + h, cy + 1, { size: fs, weight: 700, color: m.done ? '#d8ffe8' : '#ffffff', shadow: false });
      if (prog) UI().text(ctx, prog, x + w - 12 * u, cy + 1, { size: 13 * u, weight: 800, align: 'right', color: '#a8b4e0', shadow: false });
    },
    drawPreview(ctx, x, y, ppm, eq) {
      const R = G.render;
      eq = eq || G.progress.d.equip;
      ctx.save(); ctx.translate(x, y); ctx.scale(ppm, ppm);
      R.drawSled(ctx, eq.sled);
      R.drawNisse(ctx, { crouch: 0.1, arms: 'hold', eq, pom: Math.sin(G.time * 3) * 0.2, t: G.time });
      ctx.restore();
    },
  }));
  void S;
})();
