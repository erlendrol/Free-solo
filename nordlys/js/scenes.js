'use strict';
/* Scenes: title/attract, game (+pause), initials, high scores, settings, how to play, credits. */
(function () {
  const G = window.G;
  const D = G.dmd;
  const F = () => G.font;

  // ---------- UI helpers ----------
  const UI = (G.ui = {
    inRect: (r, x, y) => !!r && x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h,
    button(ctx, b, focused, pressed) {
      const x = Math.round(b.x), y = Math.round(b.y);
      ctx.fillStyle = '#05060c'; ctx.fillRect(x - 1, y - 1, b.w + 2, b.h + 2);
      ctx.fillStyle = pressed ? '#3a2a0a' : b.primary ? '#4a0e18' : '#121a3a'; ctx.fillRect(x, y, b.w, b.h);
      ctx.fillStyle = pressed ? '#2a1a04' : b.primary ? '#2a0610' : '#0a1028'; ctx.fillRect(x, y + b.h - 2, b.w, 2);
      ctx.fillStyle = focused ? '#ffd36a' : b.primary ? '#d8243a' : '#3a4a8a';
      ctx.fillRect(x, y, b.w, 1); ctx.fillRect(x, y + b.h - 1, b.w, 1); ctx.fillRect(x, y, 1, b.h); ctx.fillRect(x + b.w - 1, y, 1, b.h);
      const sc = b.big ? 2 : 1;
      const label = typeof b.label === 'function' ? b.label() : b.label;
      F().draw(ctx, label, x + b.w / 2, y + Math.round((b.h - 7 * sc) / 2) + (pressed ? 1 : 0), focused ? '#ffffff' : '#d8dcf0', { align: 'center', scale: sc, shadow: '#000000' });
    },
    logo(ctx, cx, y, scale) {
      const rows = ['#c890ff', '#a070ff', '#60e0ff', '#40ffb0', '#3cff9a', '#b8ffd8', '#ffffff'];
      const txt = 'NORDLYS';
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [2, 2], [1, 2], [2, 1]]) F().draw(ctx, txt, cx + dx * scale / 2, y + dy * scale / 2, '#05060c', { align: 'center', scale });
      F().draw(ctx, txt, cx, y, rows, { align: 'center', scale });
    },
    panelBg(ctx, r) {
      if (!r || r.w <= 0) return;
      ctx.fillStyle = '#070815'; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = '#0c1026';
      for (let y = r.y; y < r.y + r.h; y += 4) ctx.fillRect(r.x, y, r.w, 1);
    },
    dim(ctx, a) { ctx.fillStyle = `rgba(2,3,10,${a})`; ctx.fillRect(0, 0, G.W, G.H); },
    small(ctx, text, x, y, col, align) { F().draw(ctx, text, x, y, col || '#a8b0d0', { align: align || 'left', small: true }); },
    text(ctx, text, x, y, col, align, scale) { F().draw(ctx, text, x, y, col || '#ffffff', { align: align || 'left', scale: scale || 1, shadow: '#000000' }); },
  });

  // generic menu behaviour: this.buttons, this.focus
  const Menu = {
    menuDown(ptr) {
      const b = (this.buttons || []).find((q) => UI.inRect(q, ptr.x, ptr.y));
      if (b) { ptr.btn = b; this.pressedBtn = b; this.focus = this.buttons.indexOf(b); }
      return !!b;
    },
    menuUp(ptr, cancel) {
      const b = ptr.btn;
      this.pressedBtn = null;
      if (!b || cancel) return;
      if (UI.inRect(b, ptr.x, ptr.y) || ptr.type !== 'mouse') { G.audio.sfx('select'); b.action(); }
    },
    menuKey(code, down) {
      if (!down || !this.buttons || !this.buttons.length) return false;
      const n = this.buttons.length;
      if (code === 'ArrowDown' || code === 'ArrowRight' || code === 'Tab') { this.focus = (this.focus + 1 + n) % n; G.audio.sfx('blip'); return true; }
      if (code === 'ArrowUp' || code === 'ArrowLeft') { this.focus = (this.focus - 1 + n) % n; G.audio.sfx('blip'); return true; }
      if (code === 'Enter' || code === 'Space' || code === 'GpA' || code === 'NumpadEnter') { G.audio.sfx('select'); this.buttons[this.focus].action(); return true; }
      return false;
    },
    drawButtons(ctx) {
      this.buttons.forEach((b, i) => UI.button(ctx, b, i === this.focus && G.input.lastDevice !== 'touch', this.pressedBtn === b));
    },
  };
  const menuScene = (o) => Object.assign(Object.create(Menu), { focus: 0, buttons: [] }, o);

  // background: the table with a demo game (attract mode) running
  const Attract = {
    game: null, bot: null,
    ensure() {
      if (!this.game || this.game.over) {
        this.game = new G.Game({ demo: true, mode: 'normal' });
        this.bot = new G.Bot(this.game, 0.93);
      }
    },
    update(dt) {
      this.ensure();
      this.bot.update(dt);
      this.game.update(dt);
      G.render.update(dt, this.game);
      G.render.updateCamera(this.game, dt, G.L.view.h);
    },
  };
  G.attract = Attract;

  function drawFrame(ctx, game, t) {
    const L = G.L;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, G.W, G.H);
    if (!G.portrait) { UI.panelBg(ctx, L.panelL); UI.panelBg(ctx, L.panelR); }
    else { ctx.fillStyle = '#05060c'; ctx.fillRect(0, 0, G.W, L.top.h); }
    G.render.drawTable(ctx, game, L.view, t);
    // table edge shading
    ctx.fillStyle = '#000000';
    if (L.view.x > 0) { ctx.fillRect(L.view.x - 1, L.view.y, 1, L.view.h); ctx.fillRect(L.view.x + L.view.w, L.view.y, 1, L.view.h); }
  }
  function drawDmd(ctx) {
    const d = G.L.dmd;
    ctx.fillStyle = '#05060c'; ctx.fillRect(d.x - 2, d.y - 2, 96 * d.pitch + 4, 24 * d.pitch + 4);
    ctx.fillStyle = '#2a2e3c'; ctx.fillRect(d.x - 1, d.y - 1, 96 * d.pitch + 2, 1); ctx.fillRect(d.x - 1, d.y + 24 * d.pitch, 96 * d.pitch + 2, 1);
    D.draw(ctx, d.x, d.y, d.pitch);
  }
  G.drawFrame = drawFrame; G.drawDmd = drawDmd;

  let backglass = null, backglassKey = '';
  function drawBackglass(ctx, r, y0) {
    if (!r || r.w < 60) return 0;
    const w = Math.min(r.w - 12, 220), h = Math.min(Math.round(w * 1.25), r.h - y0 - 30);
    if (h < 60) return 0;
    const key = w + 'x' + h;
    if (key !== backglassKey) { backglass = G.render.makeBackglass(w, h); backglassKey = key; }
    const x = r.x + Math.round((r.w - w) / 2), y = r.y + y0;
    ctx.fillStyle = '#c8a050'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#05060c'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.drawImage(backglass, x, y);
    UI.logo(ctx, x + w / 2, y + 8, w >= 170 ? 3 : 2);
    UI.small(ctx, 'CHRISTMAS PINBALL 1992', x + w / 2, y + (w >= 170 ? 34 : 26), '#ffe8a0', 'center');
    return h + 8;
  }

  // ================= TITLE =================
  G.scenes.title = menuScene({
    enter() {
      D.cancelAll();
      D.idle = (d, t) => G.shows.attractIdle(d, t);
      Attract.ensure();
      G.audio.ensureSong(G.music.title);
      G.wakeLock.release();
      this.layout();
    },
    layout() {
      const L = G.L, W = G.W, H = G.H;
      const saved = G.savedGame();
      const items = saved ? [
        { label: 'CONTINUE', primary: true, big: true, action: () => G.continueGame() },
        { label: 'NEW GAME', action: () => G.startGame() },
      ] : [
        { label: 'START GAME', primary: true, big: true, action: () => G.startGame() },
      ];
      items.push(
        { label: () => 'MODE: ' + (G.settings.mode === 'easy' ? 'EASY' : 'NORMAL'), action: () => { G.settings.mode = G.settings.mode === 'easy' ? 'normal' : 'easy'; G.saveSettings(); } },
        { label: 'HIGH SCORES', action: () => G.setScene('scores', {}) },
        { label: 'HOW TO PLAY', action: () => G.setScene('howto') },
        { label: 'SETTINGS', action: () => G.setScene('settings', { back: 'title' }) },
        { label: 'CREDITS', action: () => G.setScene('credits') },
      );
      if (G.installPrompt && !G.isStandalone()) items.push({ label: 'INSTALL APP', action: () => G.promptInstall() });
      if (G.portrait) {
        const bw = Math.min(190, W - 24), x = Math.round((W - bw) / 2);
        let y = Math.max(L.top.h + 96, H - G.safe.b - 22 - (items.length - 1) * 21 - 32);
        this.buttons = items.map((it, i) => {
          const h = i === 0 ? 30 : 17;
          const b = Object.assign({ x, y, w: bw, h }, it);
          y += h + 4;
          return b;
        });
        this.logoY = L.top.h + 18;
      } else {
        const r = L.panelR, bw = Math.min(r.w - 24, 170), x = r.x + Math.round((r.w - bw) / 2);
        let y = Math.round(H / 2 - (items.length * 21 + 12) / 2);
        this.buttons = items.map((it, i) => {
          const h = i === 0 ? 30 : 17;
          const b = Object.assign({ x, y, w: bw, h }, it);
          y += h + 4;
          return b;
        });
      }
      this.focus = Math.min(this.focus, this.buttons.length - 1);
    },
    onResize() { this.layout(); },
    update(dt) { Attract.update(dt); D.update(dt); },
    render(ctx) {
      const t = G.sceneTime;
      drawFrame(ctx, Attract.game, t);
      const L = G.L;
      if (G.portrait) {
        UI.dim(ctx, 0.45);
        drawDmd(ctx);
        UI.logo(ctx, G.W / 2, this.logoY, 4);
        UI.small(ctx, 'CHRISTMAS PINBALL 1992', G.W / 2, this.logoY + 34, '#ffe8a0', 'center');
      } else {
        drawDmd(ctx);
        const by = L.dmd.y + 24 * L.dmd.pitch + 12;
        drawBackglass(ctx, L.panelL, by);
      }
      this.drawButtons(ctx);
      const last = this.buttons[this.buttons.length - 1];
      const hint = G.input.lastDevice === 'touch' ? 'TAP ANYWHERE TO PLAY' : 'PRESS ENTER TO PLAY';
      const hy = G.portrait ? this.logoY + 44 : last.y + last.h + 6;
      if (Math.floor(G.sceneTime * 1.5) % 3 !== 2) UI.small(ctx, hint, G.portrait ? G.W / 2 : last.x + last.w / 2, hy, '#ffe8a0', 'center');
      UI.small(ctx, 'V' + G.VERSION, G.W - 3 - G.safe.r, G.H - 7 - G.safe.b, '#3a4270', 'right');
    },
    onPointerDown(p) { if (!this.menuDown(p)) p.anyTap = true; },
    onPointerUp(p, c) {
      if (p.anyTap) { if (!c && Math.hypot(p.x - p.x0, p.y - p.y0) < 12) G.playNow(); return; }
      this.menuUp(p, c);
    },
    onKey(code, down) { if (!this.menuKey(code, down) && down && (code === 'KeyS')) G.playNow(); },
    onBack() { return false; },
  });

  G.savedGame = function () {
    const s = G.store.get('save', null);
    return s && s.v === 1 && s.ball >= 1 ? s : null;
  };
  G.continueGame = function () {
    const s = G.savedGame();
    if (!s) { G.startGame(); return; }
    G.audio.unlock();
    if (G.input.touchSeen && !(G.isStandalone && G.isStandalone()) && !G.isFullscreen()) G.goFullscreen();
    G.setScene('game', { restore: s, mode: s.mode });
  };
  G.playNow = function () { if (G.savedGame()) G.continueGame(); else G.startGame(); };
  G.toggleMusic = function () {
    const S = G.settings;
    if (S.music > 0) { S.musicPrev = S.music; S.music = 0; } else S.music = S.musicPrev || 5;
    G.saveSettings(); G.audio.applyVolumes();
  };
  G.startGame = function () {
    G.audio.unlock();
    // on phones/tablets in the browser, hide the address bar while playing
    if (G.input.touchSeen && !(G.isStandalone && G.isStandalone()) && !G.isFullscreen()) G.goFullscreen();
    G.setScene('game', { mode: G.settings.mode });
  };

  // ================= GAME =================
  const fxMap = (scene) => (type, d) => {
    const g = scene.g, A = G.audio, R = G.render;
    switch (type) {
      case 'flip': A.sfx('flip', d.side ? 200 : 56); G.vibrate(8); break;
      case 'flipUp': A.sfx('flipUp', d.side ? 200 : 56); break;
      case 'bumper': A.sfx('bumper', d.x, ['b1', 'b2', 'b3'].indexOf(d.id)); R.kick(1.2); break;
      case 'sling': A.sfx('sling', d.x); break;
      case 'hit': A.sfx(d.what === 'rubber' || d.what === 'post' ? 'rubber' : 'hit', d.x, d.v); break;
      case 'lane': A.sfx(d.lit ? 'laneLit' : 'lane', 120); break;
      case 'lanesDone': A.sfx('bells', 120); G.shows.star('BONUS ' + d.x + 'X'); R.flash(120, 70, 'gold', 0.5, 2); break;
      case 'skill': A.sfx('skill', 120); D.flash('SKILL SHOT', '75,000', 2, 4); R.flash(120, 66, 'gold', 0.6, 2); break;
      case 'inlane': A.sfx('inlane', d.id === 'inL' ? 30 : 210); break;
      case 'outlane': A.sfx('outlane', d.id === 'outL' ? 16 : 224); break;
      case 'drop': A.sfx('drop', 210); scene.tip('drop', 'PRESENTS!', 'HIT ALL 3, THEN THE CHIMNEY'); break;
      case 'bank': A.sfx('present', 210); D.flash('PRESENTS', 'SHOOT THE CHIMNEY', 2, 3); break;
      case 'dropReset': A.sfx('drop', 210); break;
      case 'standup':
        A.sfx('standup', d.id === 'K' ? 20 : 120);
        if (d.id === 'K' && d.relit) D.flash('KICKBACK', 'IS LIT', 1.4, 2);
        break;
      case 'lysDone': A.sfx('bells', 120); D.flash('L Y S', '+25,000', 1.4, 2); break;
      case 'spin': A.sfx('spin', 18); break;
      case 'orbitIn': break;
      case 'orbit': A.sfx('bells', 60); R.startSleigh(); G.shows.sleigh(d.n, d.val); break;
      case 'rampEnter': A.sfx('rampUp', 63); break;
      case 'rampFail': scene.tip('rampFail', 'ALMOST!', 'SHOOT THE SKI JUMP HARDER'); break;
      case 'jump': A.sfx('jump', 140); G.shows.jump(d.m, d.record); R.flash(212, 112, 'blue', 0.5, 1.5); break;
      case 'rampLand': A.sfx('wire', 225); break;
      case 'saucer': A.sfx('saucer', 200); break;
      case 'saucerEject': A.sfx('eject', 200); break;
      case 'present': A.sfx('present', 200); G.shows.present(d.n, d.val); R.flash(200, 236, 'gold', 0.7, 2); break;
      case 'chimney': D.flash('CHIMNEY', d.mb ? 'JACKPOT RELIT' : '5,000', 1.2, 1); break;
      case 'letter': A.sfx('letter', 120); G.shows.letters(d.n); R.flash(120, 390, 'green', 0.5, 2.5); scene.tip('letter', 'LIGHT ALL 7', 'FOR NORDLYS MULTIBALL'); break;
      case 'mbReady': D.flash('NORDLYS', 'SHOOT THE CHIMNEY!', 2.4, 3); break;
      case 'mbStart':
        A.sfx('mb', 120); G.shows.multiball(); A.playSong(G.music.multi);
        R.flash(120, 70, 'green', 1.2, 4); R.flash(200, 236, 'white', 0.6, 2); R.kick(4);
        break;
      case 'jackpot':
        A.jingle(G.music.jackpot, G.music.multi); G.shows.jackpot(d.value);
        R.flash(63, 250, 'red', 0.8, 3); R.flash(120, 300, 'gold', 0.8, 4); R.kick(5); G.vibrate([30, 40, 30]);
        break;
      case 'jackpotLit': D.flash('JACKPOT', 'IS LIT AT THE SKI JUMP', 1.6, 2); break;
      case 'mbEnd': A.playSong(G.music.main); break;
      case 'extraBallLit': D.flash('EXTRA BALL', 'SHOOT THE SLEIGH ORBIT', 2.2, 3); break;
      case 'extraBall': A.jingle(G.music.extra, g.multiball ? G.music.multi : G.music.main); G.shows.star('EXTRA BALL'); R.flash(18, 340, 'red', 0.8, 2); break;
      case 'shootAgain': D.flash('SHOOT AGAIN', '', 1.6, 3); break;
      case 'ballSaved': A.sfx('save', 120); D.flash('BALL SAVED', '', 1.4, 3); break;
      case 'kickback': A.sfx('kickback', 16); R.flash(16, 580, 'green', 0.4, 1.5); R.kick(2); break;
      case 'launch':
        A.sfx('launch', 240); if (!g.multiball) A.ensureSong(G.music.main);
        if (!d.auto && scene.tut.launch < 9) { scene.tut.launch++; G.store.set('tut', scene.tut); }
        break;
      case 'nudge': A.sfx('nudge', 120); R.kick(4); break;
      case 'tiltWarn': A.sfx('warn', 120); D.flash('WARNING', '', 1, 4); G.vibrate(60); break;
      case 'tilt': A.sfx('tilt', 120); A.stopSong(); D.flash('TILT', '', 3, 6); G.vibrate([80, 60, 80]); break;
      case 'drain': A.stopSong(); A.sfx('drain', 120); if (!d.tilted) A.jingle(G.music.drain); break;
      case 'bonus': G.shows.bonus(d.bonus, d.x, d.total, d.tilted); break;
      case 'ballStart':
        D.flash('BALL ' + d.ball, '', 1.2, 2); A.jingle(G.music.ball, G.music.main); scene.save();
        if (d.ball === 2 && scene.tut.games <= 2) scene.tip('catch', 'TIP: HOLD A FLIPPER', 'TO CATCH THE BALL, THEN AIM');
        break;
      case 'gameOver':
        D.cancelAll();
        D.show('over', 3.4, (dd, t) => { dd.text('GAME OVER', 48, 1, 4, 'b', 'c'); dd.fitText(G.fmt(d.score), 9, Math.floor(t * 3) % 2 ? 4 : 3); }, 9);
        A.playSong(G.music.over);
        scene.overT = 0;
        G.store.set('save', null);
        break;
      case 'autoNudge': D.flash('BALL SEARCH', '', 0.8, 1); break;
      case 'rescue': break;
      default: break;
    }
  };

  G.scenes.game = menuScene({
    enter(p) {
      if (p && p.resume && this.g) { this.paused = true; this.layoutPause(); return; }
      const restore = p && p.restore;
      this.g = new G.Game({ mode: (p && p.mode) || G.settings.mode, fx: fxMap(this), restore });
      this.paused = false;
      this.overT = -1;
      this.saveT = 0;
      this.tut = Object.assign({ l: 0, r: 0, launch: 0, games: 0 }, G.store.get('tut', {}));
      this.tut.games++;
      G.store.set('tut', this.tut);
      this.tips = G.store.get('tips', {});
      this.roles = new Map();
      D.cancelAll();
      D.idle = (d) => G.shows.score(d, this.g);
      if (restore) { D.flash('WELCOME BACK', 'BALL ' + this.g.ball + ' - ' + G.fmt(this.g.score), 2.2, 3); this.save(); }
      else { G.store.set('save', null); D.flash('BALL 1', G.settings.mode === 'easy' ? 'EASY MODE' : 'GOOD LUCK!', 1.6, 2); }
      G.audio.jingle(G.music.ball, G.music.main);
      G.render.cam = G.TABLE.H;
      G.wakeLock.acquire();
      this.buttons = [];
    },
    exit() { G.wakeLock.release(); this.releaseInputs(); this.save(); },
    save() {
      const g = this.g;
      if (!g || g.over) return;
      try { G.store.set('save', g.serialize()); } catch (e) { /* ignore */ }
    },
    tip(key, l1, l2) {
      if (this.tips[key]) return;
      this.tips[key] = 1;
      G.store.set('tips', this.tips);
      setTimeout(() => { if (G.scene === this && !this.g.over) D.flash(l1, l2 || '', 2.4, 2); }, 1800);
    },
    noteFlip(side) {
      const k = side ? 'r' : 'l';
      if (this.tut[k] < 9) { this.tut[k]++; G.store.set('tut', this.tut); }
    },
    plungerMode() {
      const g = this.g;
      return !g.over && g.ballInLane() && !g.laneBallAuto() && g.w.balls.length === 1;
    },
    update(dt) {
      const g = this.g;
      if (!this.paused) {
        g.update(dt);
        G.render.update(dt, g);
        G.render.updateCamera(g, dt, G.L.view.h);
        if (g.w.plungerPull > 0 && this.g.pulling) G.audio.sfx('pull', 240, g.w.plungerPull);
        this.saveT += dt;
        if (this.saveT > 3 && !g.over) { this.saveT = 0; this.save(); }
        this.serveT = this.plungerMode() ? (this.serveT || 0) + dt : 0;
      }
      D.update(this.paused ? 0 : dt);
      if (this.overT >= 0) {
        this.overT += dt;
        if (this.overT > 3.4) {
          this.overT = -1;
          G.lastScore = g.score;
          if (G.scores.rank(g.score) >= 0) G.setScene('initials', { score: g.score });
          else G.setScene('scores', { score: g.score });
        }
      }
    },
    render(ctx) {
      const g = this.g, L = G.L, t = G.sceneTime;
      drawFrame(ctx, g, t);
      drawDmd(ctx);
      // pause button
      const pb = L.pause;
      ctx.fillStyle = '#05060c'; ctx.fillRect(pb.x, pb.y, pb.w, pb.h);
      ctx.fillStyle = '#3a4a8a'; ctx.fillRect(pb.x, pb.y, pb.w, 1); ctx.fillRect(pb.x, pb.y + pb.h - 1, pb.w, 1); ctx.fillRect(pb.x, pb.y, 1, pb.h); ctx.fillRect(pb.x + pb.w - 1, pb.y, 1, pb.h);
      ctx.fillStyle = '#d8dcf0'; ctx.fillRect(pb.x + 6, pb.y + 5, 3, pb.h - 10); ctx.fillRect(pb.x + pb.w - 9, pb.y + 5, 3, pb.h - 10);
      if (G.portrait) {
        UI.small(ctx, 'BALL', 4 + G.safe.l, L.dmd.y + 4, '#6a7298');
        UI.text(ctx, String(g.ball), 6 + G.safe.l, L.dmd.y + 12, '#ffd36a', 'left', 2);
      } else {
        this.drawInfo(ctx, g);
      }
      if (!this.paused && !g.over) this.drawOnboarding(ctx, g, t);
      if (this.paused) this.renderPause(ctx);
    },
    drawInfo(ctx, g) {
      const L = G.L, r = L.panelL, d = L.dmd;
      let y = d.y + 24 * d.pitch + 14;
      const x = r.x + 10 + G.safe.l;
      const col = '#8a92b8';
      UI.small(ctx, 'BALL', x, y, col); UI.text(ctx, g.ball + ' OF ' + g.maxBalls + (g.extraBalls ? ' +' + g.extraBalls : ''), x + 40, y - 1, '#ffffff'); y += 13;
      UI.small(ctx, 'BONUS', x, y, col); UI.text(ctx, g.bonusX + 'X', x + 40, y - 1, '#ffd36a'); y += 13;
      UI.small(ctx, 'MODE', x, y, col); UI.text(ctx, g.easy ? 'EASY' : 'NORMAL', x + 40, y - 1, g.easy ? '#7fe08a' : '#ffffff'); y += 13;
      const top = G.scores.list()[0];
      UI.small(ctx, 'BEST', x, y, col); UI.text(ctx, top.name + ' ' + G.fmt(top.score), x + 40, y - 1, '#b8c4ff'); y += 13;
      if (g.bestJump) { UI.small(ctx, 'JUMP', x, y, col); UI.text(ctx, g.bestJump.toFixed(1) + ' M', x + 40, y - 1, '#9cc4ff'); y += 13; }
      // backglass in the right panel
      drawBackglass(ctx, L.panelR, Math.max(30, Math.round((L.panelR.h - L.panelR.w * 1.25) / 2)));
      // control help at the bottom of the left panel
      const hy = G.H - 34 - G.safe.b;
      if (G.input.lastDevice === 'touch') {
        UI.small(ctx, 'TAP LEFT / RIGHT HALF: FLIPPERS', x, hy, '#5a6290');
        UI.small(ctx, 'HOLD + RELEASE: LAUNCH', x, hy + 8, '#5a6290');
        UI.small(ctx, 'QUICK SWIPE UP: NUDGE', x, hy + 16, '#5a6290');
      } else {
        UI.small(ctx, 'Z / M OR SHIFTS: FLIPPERS', x, hy, '#5a6290');
        UI.small(ctx, 'SPACE: LAUNCH   X: NUDGE', x, hy + 8, '#5a6290');
        UI.small(ctx, 'P / ESC: PAUSE', x, hy + 16, '#5a6290');
      }
    },
    // first-time help without text walls: the two touch halves and the launch gesture
    drawOnboarding(ctx, g, t) {
      const L = G.L, v = L.view, touch = G.input.lastDevice === 'touch' || G.input.touchSeen;
      const tut = this.tut;
      const tx = (x) => v.x + x, ty = (y) => v.y + y - Math.round(G.render.cam);
      if (this.plungerMode()) {
        const fresh = tut.launch < 3;
        if (fresh || this.serveT > 4) {
          const pull = g.w.plungerPull;
          const msg = pull > 0.55 ? 'RELEASE!' : pull > 0 ? 'KEEP HOLDING...' : touch ? 'HOLD, THEN RELEASE' : 'HOLD SPACE, THEN RELEASE';
          const px = tx(240), py = Math.min(ty(560), v.y + v.h - 70);
          if (fresh) {
            // a pulsing "finger" over the plunger
            const r = 6 + Math.round((Math.sin(t * 5) * 0.5 + 0.5) * 4) + (pull > 0 ? 3 : 0);
            ctx.globalAlpha = 0.8;
            ctx.strokeStyle = pull > 0.55 ? '#7fe08a' : '#ffe8a0'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(px + 0.5, py + 0.5, r, 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 1;
          }
          const x = Math.min(px - 8, v.x + v.w - 6) , w = F().width(msg, 1, true) + 8;
          const bx = Math.round(Math.max(v.x + 4, x - w)), by = py - 4;
          ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(bx, by, w, 10);
          UI.small(ctx, msg, bx + 4, by + 3, pull > 0.55 ? '#7fe08a' : '#ffe8a0');
        }
        return;
      }
      // the two touch halves, until each flipper has been used a few times
      const need = Math.max(0, 3 - tut.l) + Math.max(0, 3 - tut.r);
      if (!need || g.state !== 'play') return;
      const a = Math.min(1, need / 3) * 0.85;
      ctx.globalAlpha = a;
      const cx = Math.round(G.W / 2);
      for (let y = v.y + 4; y < v.y + v.h - 4; y += 8) { ctx.fillStyle = '#ffe8a0'; ctx.fillRect(cx, y, 1, 4); }
      const yb = v.y + v.h - 46;
      const half = (side, left) => {
        if ((side ? tut.r : tut.l) >= 3) return;
        const hx = left ? Math.round(G.W / 4) : Math.round((G.W * 3) / 4);
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(hx - 30, yb - 3, 60, 22);
        UI.text(ctx, touch ? 'TAP' : left ? 'Z' : 'M', hx, yb, '#ffd36a', 'center');
        UI.small(ctx, left ? '< LEFT FLIPPER' : 'RIGHT FLIPPER >', hx, yb + 10, '#ffffff', 'center');
      };
      half(0, true); half(1, false);
      ctx.globalAlpha = 1;
    },
    // ----- pause -----
    layoutPause() {
      const W = G.W, H = G.H;
      const bw = Math.min(170, W - 30), x = Math.round((W - bw) / 2);
      let y = Math.round(H / 2 - 62);
      const items = [
        { label: 'RESUME', primary: true, big: true, action: () => this.resume() },
        { label: () => 'MUSIC: ' + (G.settings.music > 0 ? 'ON' : 'OFF'), action: () => G.toggleMusic() },
        { label: 'RESTART', action: () => { this.paused = false; G.store.set('save', null); G.setScene('game', { mode: G.settings.mode }); } },
        { label: 'SETTINGS', action: () => G.setScene('settings', { back: 'game' }) },
        { label: 'QUIT TO TITLE', action: () => { G.audio.stopSong(); G.setScene('title'); } },
      ];
      this.buttons = items.map((it, i) => { const h = i === 0 ? 28 : 18; const b = Object.assign({ x, y, w: bw, h }, it); y += h + 5; return b; });
      this.focus = 0;
    },
    pause() {
      if (this.paused || this.g.over) return;
      this.paused = true;
      this.releaseInputs();
      this.layoutPause();
      G.audio.sfx('back');
      if (G.audio.ctx && G.audio.seq) G.audio.ctx.suspend().catch(() => {});
    },
    resume() {
      this.paused = false;
      this.buttons = [];
      if (G.audio.ctx) G.audio.ctx.resume().catch(() => {});
    },
    renderPause(ctx) {
      UI.dim(ctx, 0.6);
      UI.text(ctx, 'PAUSED', G.W / 2, this.buttons[0].y - 22, '#ffd36a', 'center', 2);
      this.drawButtons(ctx);
    },
    onResize() { if (this.paused) this.layoutPause(); },
    onHide() { this.pause(); this.save(); },
    releaseInputs() {
      if (!this.g) return;
      this.g.flip(0, false); this.g.flip(1, false);
      if (this.g.pulling) this.g.plunger(false);
      if (this.roles) this.roles.clear();
    },
    // ----- input -----
    onPointerDown(p) {
      if (this.paused) { this.menuDown(p); return; }
      if (UI.inRect(G.L.pause, p.x, p.y)) { p.role = 'pause'; return; }
      const g = this.g;
      if (g.over) { if (this.overT > 0.8) this.overT = 99; return; }
      if (this.plungerMode()) { p.role = 'plunger'; g.plunger(true); return; }
      p.role = p.x < G.W / 2 ? 'L' : 'R';
      g.flip(p.role === 'L' ? 0 : 1, true);
      this.noteFlip(p.role === 'L' ? 0 : 1);
    },
    onPointerUp(p, cancel) {
      if (this.paused) { this.menuUp(p, cancel); return; }
      if (p.role === 'pause') { if (UI.inRect(G.L.pause, p.x, p.y)) this.pause(); return; }
      const others = [...G.input.pointers.values()].filter((q) => q.role === p.role);
      if (p.role === 'L' || p.role === 'R') { if (!others.length) this.g.flip(p.role === 'L' ? 0 : 1, false); }
      else if (p.role === 'plunger') { if (!others.length) this.g.plunger(false); }
    },
    onSwipe(p, dir) {
      if (this.paused || this.g.over || p.role === 'plunger') return;
      this.g.nudge(G.clamp(dir, -1, 1) * 70, -170);
    },
    onShake(dx) { if (!this.paused && !this.g.over) this.g.nudge(dx * 80, -160); },
    onKey(code, down) {
      const K = G.input.keyIs;
      if (this.paused) {
        if (down && (K(code, 'pause') || code === 'GpBack')) { this.resume(); return; }
        this.menuKey(code, down);
        return;
      }
      const g = this.g;
      if (K(code, 'pause')) { if (down) this.pause(); return; }
      if (g.over) { if (down && this.overT > 0.8) this.overT = 99; return; }
      if (K(code, 'left')) { g.flip(0, down); if (down) this.noteFlip(0); }
      else if (K(code, 'right')) { g.flip(1, down); if (down) this.noteFlip(1); }
      else if (K(code, 'plunger')) g.plunger(down);
      else if (K(code, 'nudge')) { if (down) g.nudge((Math.random() - 0.5) * 60, -170); }
    },
    onBack() { if (this.paused) this.resume(); else this.pause(); return true; },
  });

  // ================= INITIALS =================
  const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅ0123456789 ';
  G.scenes.initials = menuScene({
    enter(p) {
      this.score = p.score;
      const last = G.store.get('initials', 'AAA');
      this.chars = last.split('').map((c) => Math.max(0, ALPHA.indexOf(c)));
      this.pos = 0;
      D.cancelAll();
      D.idle = (d, t) => { d.text('NEW HIGH SCORE', 48, 1, Math.floor(t * 3) % 2 ? 4 : 3, 'b', 'c'); d.fitText(G.fmt(this.score), 9, 4); };
      G.audio.playSong(G.music.hiscore);
      this.layout();
    },
    layout() {
      const W = G.W, H = G.H;
      const cx = W / 2, y = Math.round(H / 2 - 10);
      this.slots = [0, 1, 2].map((i) => ({ x: Math.round(cx - 54 + i * 36), y, w: 32, h: 30 }));
      this.ups = this.slots.map((s, i) => ({ x: s.x, y: s.y - 24, w: s.w, h: 20, label: '+', action: () => this.bump(i, 1) }));
      this.downs = this.slots.map((s, i) => ({ x: s.x, y: s.y + s.h + 4, w: s.w, h: 20, label: '-', action: () => this.bump(i, -1) }));
      const ok = { x: Math.round(cx - 50), y: y + 64, w: 100, h: 24, label: 'OK', primary: true, big: true, action: () => this.done() };
      this.buttons = [...this.ups, ...this.downs, ok];
      this.focus = this.buttons.length - 1;
    },
    onResize() { this.layout(); },
    bump(i, d) { this.pos = i; this.chars[i] = (this.chars[i] + d + ALPHA.length) % ALPHA.length; },
    done() {
      const name = this.chars.map((c) => ALPHA[c]).join('');
      G.store.set('initials', name);
      const rank = G.scores.add(name, this.score);
      G.setScene('scores', { highlight: rank, score: this.score });
    },
    update(dt) { Attract.update(dt); D.update(dt); },
    render(ctx) {
      drawFrame(ctx, Attract.game, G.sceneTime);
      UI.dim(ctx, 0.7);
      drawDmd(ctx);
      UI.text(ctx, 'ENTER YOUR INITIALS', G.W / 2, this.slots[0].y - 46, '#ffd36a', 'center');
      this.slots.forEach((s, i) => {
        ctx.fillStyle = '#05060c'; ctx.fillRect(s.x - 1, s.y - 1, s.w + 2, s.h + 2);
        ctx.fillStyle = i === this.pos ? '#2a3a7a' : '#121a3a'; ctx.fillRect(s.x, s.y, s.w, s.h);
        UI.text(ctx, ALPHA[this.chars[i]], s.x + s.w / 2, s.y + 8, i === this.pos && Math.floor(G.sceneTime * 3) % 2 ? '#ffffff' : '#ffd36a', 'center', 2);
      });
      this.drawButtons(ctx);
      UI.small(ctx, 'KEYBOARD: TYPE LETTERS, ENTER', G.W / 2, G.H - 12 - G.safe.b, '#4a5280', 'center');
    },
    onPointerDown(p) {
      if (this.menuDown(p)) return;
      const i = this.slots.findIndex((s) => UI.inRect(s, p.x, p.y));
      if (i >= 0) { this.pos = i; this.bump(i, 1); }
    },
    onPointerUp(p, c) { this.menuUp(p, c); },
    onKey(code, down) {
      if (!down) return;
      if (/^Key[A-Z]$/.test(code)) { this.chars[this.pos] = ALPHA.indexOf(code[3]); this.pos = Math.min(2, this.pos + 1); G.audio.sfx('blip'); return; }
      if (code === 'ArrowUp') { this.bump(this.pos, 1); return; }
      if (code === 'ArrowDown') { this.bump(this.pos, -1); return; }
      if (code === 'ArrowLeft') { this.pos = Math.max(0, this.pos - 1); return; }
      if (code === 'ArrowRight') { this.pos = Math.min(2, this.pos + 1); return; }
      if (code === 'Backspace') { this.pos = Math.max(0, this.pos - 1); return; }
      if (code === 'Enter' || code === 'NumpadEnter' || code === 'GpA') { G.audio.sfx('select'); this.done(); }
    },
    onBack() { this.done(); return true; },
  });

  // ================= HIGH SCORES =================
  G.scenes.scores = menuScene({
    enter(p) {
      this.highlight = p && p.highlight != null ? p.highlight : -1;
      this.fromGame = !!(p && p.score != null);
      D.cancelAll();
      D.idle = (d, t) => G.shows.attractIdle(d, t + 6.4);
      if (!this.fromGame || this.highlight < 0) G.audio.ensureSong(this.fromGame ? G.music.title : G.music.title);
      this.layout();
    },
    layout() {
      const W = G.W, H = G.H, bw = Math.min(120, (W - 40) / 2);
      const y = Math.min(H - 34 - G.safe.b, Math.round(H / 2 + 62));
      this.buttons = [
        { x: Math.round(W / 2 - bw - 4), y, w: bw, h: 24, label: 'PLAY AGAIN', primary: true, action: () => G.startGame() },
        { x: Math.round(W / 2 + 4), y, w: bw, h: 24, label: 'MENU', action: () => G.setScene('title') },
      ];
      this.focus = 0;
    },
    onResize() { this.layout(); },
    update(dt) { Attract.update(dt); D.update(dt); },
    render(ctx) {
      drawFrame(ctx, Attract.game, G.sceneTime);
      UI.dim(ctx, 0.7);
      drawDmd(ctx);
      const W = G.W, y0 = this.buttons[0].y - 112;
      UI.text(ctx, 'HIGH SCORES', W / 2, y0, '#ffd36a', 'center', 2);
      G.scores.list().forEach((s, i) => {
        const y = y0 + 26 + i * 15;
        const hl = i === this.highlight && Math.floor(G.sceneTime * 4) % 2 === 0;
        const col = hl ? '#ffffff' : i === 0 ? '#ffd36a' : '#b8c4ff';
        UI.text(ctx, i + 1 + '.', W / 2 - 74, y, col);
        UI.text(ctx, s.name, W / 2 - 56, y, col);
        UI.text(ctx, G.fmt(s.score), W / 2 + 74, y, col, 'right');
      });
      if (G.lastScore != null && this.fromGame) UI.small(ctx, 'YOUR SCORE ' + G.fmt(G.lastScore), W / 2, y0 + 104, '#7fe08a', 'center');
      this.drawButtons(ctx);
    },
    onPointerDown(p) { this.menuDown(p); },
    onPointerUp(p, c) { this.menuUp(p, c); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'Backspace')) G.setScene('title'); else this.menuKey(code, down); },
    onBack() { G.setScene('title'); return true; },
  });

  // ================= SETTINGS =================
  G.scenes.settings = menuScene({
    enter(p) {
      this.back = (p && p.back) || 'title'; this.confirm = 0; this.layout();
      if (G.audio.ctx && G.audio.ctx.state === 'suspended') G.audio.ctx.resume().catch(() => {}); // previews work from the pause menu too
    },
    layout() {
      const S = G.settings, W = G.W, H = G.H;
      const bw = Math.min(210, W - 20), x = Math.round((W - bw) / 2);
      const vol = (k) => () => k.toUpperCase().replace('SFX', 'SOUND FX') + ': ' + '='.repeat(S[k]) + '-'.repeat(10 - S[k]);
      const items = [
        { label: () => 'MODE: ' + (S.mode === 'easy' ? 'EASY (LONG BALL SAVE, NO TILT)' : 'NORMAL'), action: () => { S.mode = S.mode === 'easy' ? 'normal' : 'easy'; G.saveSettings(); }, small: true },
        { label: vol('music'), action: () => { S.music = (S.music + 1) % 11; G.saveSettings(); G.audio.applyVolumes(); } , adj: 'music' },
        { label: vol('sfx'), action: () => { S.sfx = (S.sfx + 1) % 11; G.saveSettings(); G.audio.applyVolumes(); G.audio.sfx('bumper', 128); }, adj: 'sfx' },
        { label: () => 'VIBRATION: ' + (S.haptics ? 'ON' : 'OFF'), action: () => { S.haptics = !S.haptics; G.saveSettings(); G.vibrate(30); } },
        { label: () => 'SHAKE TO NUDGE: ' + (S.shake ? 'ON' : 'OFF'), action: () => { S.shake = !S.shake; G.saveSettings(); } },
        { label: () => 'FULLSCREEN: ' + (G.isFullscreen() ? 'ON' : 'OFF'), action: () => { if (G.isFullscreen()) G.exitFullscreen(); else G.goFullscreen(); } },
        { label: () => (this.confirm > 0 ? 'SURE? TAP AGAIN' : 'RESET HIGH SCORES'), action: () => { if (this.confirm > 0) { G.scores.reset(); this.confirm = 0; G.dmd.flash('SCORES', 'RESET', 1); } else this.confirm = 3; } },
        { label: 'BACK', primary: true, action: () => this.leave() },
      ];
      const h = 17, gap = 4;
      let y = Math.max(G.portrait ? G.L.top.h + 24 : 30, Math.round((H - items.length * (h + gap)) / 2) + 8);
      this.buttons = items.map((it) => { const b = Object.assign({ x, y, w: bw, h }, it); y += h + gap; return b; });
      // -/+ for volumes
      for (const b of this.buttons) if (b.adj) {
        b.w = bw - 44;
        const k = b.adj;
        this.buttons.push({ x: x + bw - 40, y: b.y, w: 18, h, label: '-', action: () => { S[k] = Math.max(0, S[k] - 1); G.saveSettings(); G.audio.applyVolumes(); } });
        this.buttons.push({ x: x + bw - 18, y: b.y, w: 18, h, label: '+', action: () => { S[k] = Math.min(10, S[k] + 1); G.saveSettings(); G.audio.applyVolumes(); if (k === 'sfx') G.audio.sfx('bumper', 128); } });
      }
      this.focus = Math.min(this.focus, this.buttons.length - 1);
    },
    leave() {
      if (this.back === 'game' && G.scenes.game.g) {
        G.setScene('game', { resume: true });
        if (G.audio.ctx) G.audio.ctx.suspend().catch(() => {});
      }
      else G.setScene('title');
    },
    onResize() { this.layout(); },
    update(dt) { if (this.confirm > 0) this.confirm -= dt; Attract.update(dt); D.update(dt); },
    render(ctx) {
      if (this.back === 'game' && G.scenes.game.g) drawFrame(ctx, G.scenes.game.g, G.sceneTime);
      else drawFrame(ctx, Attract.game, G.sceneTime);
      UI.dim(ctx, 0.75);
      UI.text(ctx, 'SETTINGS', G.W / 2, this.buttons[0].y - 20, '#ffd36a', 'center', 2);
      this.buttons.forEach((b, i) => {
        if (b.small) {
          UI.button(ctx, Object.assign({}, b, { label: '' }), i === this.focus && G.input.lastDevice !== 'touch', this.pressedBtn === b);
          UI.small(ctx, b.label(), b.x + b.w / 2, b.y + 6, '#d8dcf0', 'center');
        } else UI.button(ctx, b, i === this.focus && G.input.lastDevice !== 'touch', this.pressedBtn === b);
      });
    },
    onPointerDown(p) { this.menuDown(p); },
    onPointerUp(p, c) { this.menuUp(p, c); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'Backspace' || code === 'GpBack')) this.leave(); else this.menuKey(code, down); },
    onBack() { this.leave(); return true; },
  });

  // ================= HOW TO PLAY =================
  G.scenes.howto = menuScene({
    enter() { this.layout(); },
    layout() {
      const W = G.W, H = G.H;
      this.buttons = [{ x: Math.round(W / 2 - 50), y: H - 30 - G.safe.b, w: 100, h: 22, label: 'GOT IT', primary: true, action: () => G.setScene('title') }];
      this.focus = 0;
    },
    onResize() { this.layout(); },
    update(dt) { Attract.update(dt); D.update(dt); },
    render(ctx) {
      drawFrame(ctx, Attract.game, G.sceneTime);
      UI.dim(ctx, 0.82);
      const W = G.W, x = Math.round(W / 2 - Math.min(W - 16, 250) / 2), w = Math.min(W - 16, 250);
      const lh = G.clamp(Math.floor((G.H - 110) / 19), 7, 12);
      let y = Math.max(8, Math.round((G.H - 40 - (lh * 16 + 70)) / 2));
      const H1 = (s) => { UI.text(ctx, s, W / 2, y, '#ffd36a', 'center'); y += 12; };
      const P = (s, c) => { UI.small(ctx, s, x, y, c || '#c8d0f0'); y += lh; };
      H1('HOW TO PLAY');
      // touch zone diagram
      const zh = 30;
      ctx.fillStyle = '#16224e'; ctx.fillRect(x, y, w / 2 - 2, zh); ctx.fillStyle = '#22336e'; ctx.fillRect(x + w / 2 + 2, y, w / 2 - 2, zh);
      UI.small(ctx, 'TAP / HOLD', x + w / 4, y + 6, '#ffffff', 'center'); UI.small(ctx, 'LEFT FLIPPER', x + w / 4, y + 16, '#ffd36a', 'center');
      UI.small(ctx, 'TAP / HOLD', x + (3 * w) / 4, y + 6, '#ffffff', 'center'); UI.small(ctx, 'RIGHT FLIPPER', x + (3 * w) / 4, y + 16, '#ffd36a', 'center');
      y += zh + 5;
      P('BALL IN THE LANE: HOLD ANYWHERE, RELEASE TO LAUNCH.');
      P('QUICK SWIPE UP OR SHAKE = NUDGE. NOT TOO MUCH...');
      P('KEYS: Z/M OR SHIFTS, SPACE LAUNCH, X NUDGE, P PAUSE.');
      y += 4;
      H1('THE TABLE');
      P('SKI JUMP RAMP: JUMP FOR METRES AND POINTS.', '#9cc4ff');
      P('J-U-L LANES: RAISE THE BONUS MULTIPLIER.', '#ffe8a0');
      P('FLIPPERS MOVE THE LIT LANES.', '#ffe8a0');
      P('3 PRESENTS (TARGETS), THEN THE CHIMNEY', '#ff8a96');
      P('  = PRESENT DELIVERED. 3 PRESENTS LIGHT EXTRA BALL.', '#ff8a96');
      P('SLEIGH ORBIT (LEFT LANE), L-Y-S TARGETS.', '#b0ffb8');
      P('K TARGET RELIGHTS THE KICKBACK.', '#b0ffb8');
      y += 2;
      P('EVERY JUMP, ORBIT AND COMPLETED SET LIGHTS', '#ffffff');
      P('A LETTER OF N-O-R-D-L-Y-S ON THE TREE.', '#ffffff');
      P('ALL 7: SHOOT THE CHIMNEY FOR MULTIBALL.', '#7fe08a');
      P('MULTIBALL: THE SKI JUMP SCORES THE JACKPOT.', '#7fe08a');
      this.drawButtons(ctx);
    },
    onPointerDown(p) { if (!this.menuDown(p)) G.setScene('title'); },
    onPointerUp(p, c) { this.menuUp(p, c); },
    onKey(code, down) { if (down) G.setScene('title'); },
    onBack() { G.setScene('title'); return true; },
  });

  // ================= CREDITS =================
  const CREDITS = [
    ['NORDLYS', '#ffd36a', 2], ['A CHRISTMAS PINBALL', '#9cc4ff'], ['', ''],
    ['TABLE, CODE, PIXELS AND SOUND', '#8a92b8'], ['CLAUDE', '#ffffff'], ['', ''],
    ['MADE IN DECEMBER 2026', '#8a92b8'], ['AS A CHRISTMAS PRESENT FOR', '#8a92b8'], ['ERLEND', '#ffd36a', 2], ['', ''],
    ['MUSIC', '#8a92b8'], ['MORKETID THEME - ORIGINAL', '#ffffff'], ['DECK THE HALLS - TRADITIONAL', '#ffffff'], ['GOOD KING WENCESLAS - TRADITIONAL', '#ffffff'], ['', ''],
    ['WITH A NOD TO', '#8a92b8'], ['THE AMIGA PINBALL TABLES OF 1992', '#ffffff'], ['A CERTAIN SKI JUMP IN TRONDHEIM', '#ffffff'], ['A CABIN, A STOUT AND A FOOTBALLER', '#ffffff'], ['', ''],
    ['THANKS FOR PLAYING', '#7fe08a'], ['GOD JUL!', '#ff6070', 2],
  ];
  G.scenes.credits = menuScene({
    enter() { this.y = 0; this.buttons = []; },
    update(dt) { Attract.update(dt); D.update(dt); this.y += dt * 16; },
    render(ctx) {
      drawFrame(ctx, Attract.game, G.sceneTime);
      UI.dim(ctx, 0.8);
      const H = G.H;
      let y = H - this.y;
      for (const [s, c, sc] of CREDITS) {
        if (s) UI.text(ctx, s.replace('MORKETID', 'MØRKETID'), G.W / 2, Math.round(y), c, 'center', sc || 1);
        y += sc ? 22 : 12;
      }
      if (y < 0) this.y = 0;
      UI.small(ctx, 'TAP TO RETURN', G.W / 2, H - 10 - G.safe.b, '#4a5280', 'center');
    },
    onPointerDown() { G.setScene('title'); },
    onKey(code, down) { if (down) G.setScene('title'); },
    onBack() { G.setScene('title'); return true; },
  });
})();
