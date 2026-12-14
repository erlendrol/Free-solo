'use strict';
/* Scenes: boot, cracktro intro, menus, team select, pre-match, match, result */
(function () {
  const G = window.G;
  const S = G.scenes;
  const I = () => G.input;
  const F = () => G.font;

  // ================= shared visuals =================
  const flakes = [];
  function ensureFlakes() {
    const n = Math.round((G.W * G.H) / 520);
    while (flakes.length < n) flakes.push({ x: Math.random() * G.W, y: Math.random() * G.H, z: 0.4 + Math.random() * 1.4, p: Math.random() * 6 });
  }
  function backdrop(c, t, opts = {}) {
    const W = G.W, H = G.H;
    for (let y = 0; y < H; y += 2) {
      const k = y / H;
      c.fillStyle = `rgb(${Math.round(4 + k * 10)},${Math.round(6 + k * 18)},${Math.round(30 + k * 40)})`;
      c.fillRect(0, y, W, 2);
    }
    ensureFlakes();
    c.fillStyle = 'rgba(255,255,255,0.8)';
    for (const f of flakes) {
      f.y += f.z * 0.35;
      f.x += Math.sin(t * 1.3 + f.p) * 0.15;
      if (f.y > H) { f.y = -2; f.x = Math.random() * W; }
      if (f.x < 0) f.x += W; if (f.x > W) f.x -= W;
      const s = f.z > 1.4 ? 2 : 1;
      c.fillRect(Math.round(f.x), Math.round(f.y), s, s);
    }
    if (opts.ground !== false) {
      // snowy ground strip with pixel hills
      for (let x = 0; x < W; x++) {
        const h = 10 + Math.round(Math.sin(x * 0.03) * 3 + Math.sin(x * 0.011 + 1) * 4);
        c.fillStyle = '#dfe6f2';
        c.fillRect(x, H - h, 1, h);
        c.fillStyle = '#b7c3da';
        c.fillRect(x, H - h, 1, 1);
      }
    }
  }
  G.backdrop = backdrop;

  /** a little pixel Christmas tree with blinking lights and presents */
  function drawXmasTree(c, cx, gy, t) {
    cx = Math.round(cx); gy = Math.round(gy);
    const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(cx + x, gy + y, w, h); };
    R(-2, -6, 4, 6, '#5a3218');
    const tiers = [[-38, 12, 1, 9], [-28, 13, 4, 15], [-18, 13, 6, 21]];
    for (const [y0, rows, w0, w1] of tiers) {
      for (let i = 0; i < rows; i++) {
        const w = Math.round(w0 + (w1 - w0) * (i / (rows - 1)));
        const x = -Math.floor(w / 2);
        R(x, y0 + i, w, 1, '#1f6b2e');
        R(x, y0 + i, 1, 1, '#2f8f40');
        R(x + w - 1, y0 + i, 1, 1, '#174f22');
        if (i === rows - 1) for (let k = 0; k < w; k += 2) R(x + k, y0 + i, 1, 1, '#eef4ff');
      }
    }
    // star
    const glow = (Math.sin(t * 4) + 1) / 2;
    R(-1, -40, 3, 1, '#ffd23a'); R(0, -41, 1, 3, '#ffd23a');
    if (glow > 0.6) { R(-2, -40, 1, 1, '#fff6b0'); R(2, -40, 1, 1, '#fff6b0'); R(0, -42, 1, 1, '#fff6b0'); }
    // lights
    const cols = ['#ff4040', '#ffd23a', '#40c8ff', '#40ff70', '#ff70ff'];
    const spots = [[0, -34], [-2, -30], [2, -28], [-4, -24], [3, -22], [-1, -20], [-6, -16], [5, -15], [0, -13], [-8, -9], [-3, -8], [7, -7], [2, -5], [-9, -6]];
    spots.forEach(([x, y], i) => {
      const on = (Math.floor(t * 3) + i) % 3 !== 0;
      R(x, y, 1, 1, on ? cols[i % cols.length] : '#0f3a18');
    });
    // presents
    R(-15, -5, 7, 5, '#c8102e'); R(-12, -5, 1, 5, '#ffd23a'); R(-15, -3, 7, 1, '#ffd23a'); R(-13, -7, 3, 2, '#ffd23a');
    R(8, -4, 6, 4, '#1f4fb3'); R(10, -4, 1, 4, '#ffffff'); R(8, -2, 6, 1, '#ffffff');
    R(14, -3, 4, 3, '#1c7a32'); R(15, -3, 1, 3, '#ff4040');
  }
  G.drawXmasTree = drawXmasTree;

  function copperBar(c, y, h, hue, alpha = 1) {
    const W = G.W;
    for (let i = 0; i < h; i++) {
      const k = Math.sin((i + 0.5) / h * Math.PI);
      const l = Math.round(12 + k * 52);
      c.fillStyle = `hsla(${hue},85%,${l}%,${alpha})`;
      c.fillRect(0, Math.round(y + i), W, 1);
    }
  }
  G.copperBar = copperBar;

  const LOGO_GRAD = ['#ffffff', '#fff0b0', '#ffd23a', '#ff9a2a', '#ff5a1a', '#d8301a', '#a01a10'];
  let logoCache = null;
  function logoCanvas(scale) {
    if (logoCache && logoCache.scale === scale) return logoCache.cv;
    const txt = 'BOXING DAY';
    const w = F().width(txt, scale) + 4, h = 7 * scale + 4;
    const [cv, x] = G.makeCanvas(w, h);
    for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2], [2, 2], [3, 3], [2, 3]]) F().draw(x, txt, dx, dy, '#120a20', { scale });
    F().draw(x, txt, 1, 1, LOGO_GRAD, { scale });
    logoCache = { scale, cv };
    return cv;
  }
  function drawLogo(c, cx, y, t, wobble = true) {
    const scale = G.W >= 260 && G.H >= 200 ? 4 : 3;
    const cv = logoCanvas(scale);
    const x0 = Math.round(cx - cv.width / 2);
    G.logoBox = { x: x0, y, w: cv.width, h: cv.height, adv: 6 * scale }; // read by js/eggs.js (tappable letters)
    for (let sx = 0; sx < cv.width; sx += 2) {
      let dy = wobble ? Math.round(Math.sin(t * 2.4 + sx * 0.045) * 3) : 0;
      if (G.eggs) dy += G.eggs.logoHop(Math.floor(sx / (6 * scale))); // hook: js/eggs.js makes tapped letters hop
      c.drawImage(cv, sx, 0, 2, cv.height, x0 + sx, y + dy, 2, cv.height);
    }
    F().draw(c, "'91", x0 + cv.width - 18, y + cv.height + 1, ['#bff4ff', '#7fe0ff', '#40c8ff', '#2090e0', '#1060c0', '#0840a0', '#062a70'], { scale: 2, shadow: '#000' });
    return cv.height;
  }
  G.drawLogo = drawLogo;

  function blink(rate = 0.5) { return Math.floor(performance.now() / 1000 / rate) % 2 === 0; }

  function tapIn(r) {
    for (const t of I().taps) if (t.x >= r.x && t.x <= r.x + r.w && t.y >= r.y && t.y <= r.y + r.h) return true;
    return false;
  }

  function anyTap() { return I().taps.length > 0; }

  /** generic vertical menu. items: {label, value?, action?, left?, right?, disabled?} */
  function runMenu(sc, items) {
    const m = I().menu;
    if (sc.sel == null) sc.sel = 0;
    const n = items.length;
    const step = (d) => { let s = sc.sel; for (let k = 0; k < n; k++) { s = (s + d + n) % n; if (!items[s].disabled) break; } sc.sel = s; G.audio.blip(); };
    if (m.up) step(-1);
    if (m.down) step(1);
    const it = items[sc.sel];
    if (m.left && it.left) { it.left(); G.audio.blip(); }
    if (m.right && it.right) { it.right(); G.audio.blip(); }
    if (m.ok && it.action && !it.disabled) { G.audio.select(); it.action(); return; }
    if (sc.rects) {
      for (let i = 0; i < sc.rects.length; i++) {
        if (items[i] && !items[i].disabled && tapIn(sc.rects[i])) {
          sc.sel = i;
          G.audio.select();
          if (items[i].action) items[i].action(); else if (items[i].right) items[i].right();
          return;
        }
      }
    }
  }
  /** row height for menus: bigger targets for fingers */
  function menuLineH(avail, n) {
    return Math.max(10, Math.min(I().touchSeen ? 22 : 16, Math.floor(avail / n)));
  }
  function drawMenu(c, sc, items, y0, t, lineH = 14, cols = 1) {
    sc.rects = [];
    const W = G.W;
    const rows = Math.ceil(items.length / cols);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const col = cols > 1 && i >= rows ? 1 : 0, row = cols > 1 ? i % rows : i;
      const top = y0 - 4 + row * lineH;
      const cx = cols > 1 ? (col ? W * 0.75 : W * 0.25) : W / 2;
      const x0 = cols > 1 ? col * Math.floor(W / 2) : 0, w = cols > 1 ? Math.floor(W / 2) : W;
      const label = it.value ? `${it.label}: ${it.value()}` : it.label;
      const ty = top + Math.floor((lineH - 7) / 2);
      if (i === sc.sel) {
        if (cols > 1) copperBarRect(c, x0 + 2, top + 1, w - 4, lineH - 2, (t * 40) % 360);
        else copperBar(c, top + 1, lineH - 2, (t * 40) % 360, 0.9);
      }
      F().draw(c, label, cx, ty, it.disabled ? '#666677' : i === sc.sel ? '#ffffff' : '#c8d4ff', { align: 'center', shadow: '#000' });
      sc.rects.push({ x: x0, y: top, w, h: lineH });
    }
  }

  // ================= BOOT =================
  S.boot = {
    enter() { this.t = 0; this.phase = 'wait'; },
    update(dt) {
      this.t += dt;
      if (this.phase === 'wait' && (I().anyPressed || I().menu.ok)) {
        G.audio.unlock();
        if (I().touchSeen) G.goFullscreen();
        this.phase = 'decrunch'; this.t = 0;
      }
      if (this.phase === 'decrunch' && this.t > 1.1) G.setScene('intro');
    },
    render(c) {
      const W = G.W, H = G.H;
      if (this.phase === 'decrunch') {
        for (let y = 0; y < H; y += 1 + Math.floor(Math.random() * 3)) {
          c.fillStyle = `hsl(${Math.floor(Math.random() * 360)},90%,${30 + Math.random() * 40}%)`;
          c.fillRect(0, y, W, 3);
        }
        c.fillStyle = '#000';
        c.fillRect(W / 2 - 50, H / 2 - 8, 100, 16);
        F().draw(c, 'DECRUNCHING...', W / 2, H / 2 - 3, '#ffffff', { align: 'center' });
        return;
      }
      c.fillStyle = '#000';
      c.fillRect(0, 0, W, H);
      // floppy disk
      const x = Math.round(W / 2 - 16), y = Math.round(H / 2 - 40);
      c.fillStyle = '#2d58c8'; c.fillRect(x, y, 32, 32);
      c.fillStyle = '#9aa4b8'; c.fillRect(x + 8, y, 16, 11);
      c.fillStyle = '#2d58c8'; c.fillRect(x + 18, y + 2, 4, 7);
      c.fillStyle = '#f4f4f4'; c.fillRect(x + 4, y + 16, 24, 14);
      F().draw(c, 'BD91', x + 5, y + 20, '#d4202a');
      const msg = 'INSERT DISK';
      F().draw(c, msg, W / 2, y + 42, '#ffffff', { align: 'center' });
      if (blink(0.6)) F().draw(c, 'TAP OR PRESS ANY KEY', W / 2, y + 58, '#ffd23a', { align: 'center' });
      F().draw(c, 'BEST WITH SOUND ON', W / 2, H - 14, '#6a7aa8', { align: 'center' });
    },
  };

  // ================= INTRO (cracktro) =================
  // the player's name from the calendar (KAL in js/lang.js), in letters the pixel font has ('' when there is none)
  const NAME = F().fold(KAL.NAME);
  const SCROLL =
    'HO HO HO!     CLAUDE IS PROUD TO PRESENT     * BOXING DAY \'91 *     A CHRISTMAS PRESENT FOR ' + (NAME || 'YOU') + ', CODED IN DECEMBER 2026.     ' +
    'GREETINGS FLY OUT TO:  FOOTMASTER 91 HQ  *  THE MØRKETID BREWERY  *  JULELANDSBY  *  THE COLDITZ ESCAPE COMMITTEE  *  ' +
    'KAPITALKOMPASSET  *  THE WOOD STOVE  *  AND EVERYONE WHO EVER WAITED FOR DISK 2 ...     ' + KAL.t('GOD JUL OG GODT NYTT ÅR!', 'MERRY CHRISTMAS AND A HAPPY NEW YEAR!') + '     ' +
    'THE SNOWBOUND FOOTBALL GAME THAT NEVER CAME OUT IN 1991 ... UNTIL NOW!     ' +
    'QUICK GUIDE: MOVE WITH THE STICK, TAP PASS, HOLD AND RELEASE SHOOT FOR POWER - THEN STEER THE BALL FOR AFTERTOUCH. ' +
    'WITHOUT THE BALL, PASS SWITCHES PLAYER AND SHOOT IS A SLIDING TACKLE. MIND THE REF - HE HAS A BEARD THIS MONTH!     ' +
    'THE ORANGE BALL IS MANDATORY IN SNOW, AS ANY 1991 REFEREE WILL TELL YOU.     ' +
    'NO SNOWMEN WERE HARMED IN THE MAKING OF THIS GAME.     RUMOUR HAS IT THERE ARE SECRETS HIDDEN IN HERE ...     LET\'S WRAP ...                    ';

  S.intro = {
    enter() {
      this.t = 0; this.idle = 0; this.scroll = 0;
      G.audio.ensureSong(G.music.jingle);
    },
    update(dt) {
      this.t += dt; this.idle += dt;
      this.scroll += dt * 62;
      if (I().anyPressed) { G.audio.unlock(); G.audio.select(); G.setScene('menu'); return; }
      if (this.idle > 75) G.setScene('match', demoParams('intro'));
    },
    render(c) {
      const W = G.W, H = G.H, t = this.t;
      c.fillStyle = '#000';
      c.fillRect(0, 0, W, H);
      // copper bars
      const hues = [0, 120, 45, 210];
      for (let i = 0; i < hues.length; i++) {
        const y = H * 0.5 + Math.sin(t * 1.5 + i * 0.9) * H * 0.3;
        copperBar(c, y - 7, 14, hues[i]);
      }
      ensureFlakes();
      // stars/snow
      c.fillStyle = 'rgba(255,255,255,0.85)';
      for (const f of flakes) {
        f.y += f.z * 0.3; f.x += Math.sin(t + f.p) * 0.1;
        if (f.y > H) { f.y = -2; f.x = Math.random() * W; }
        c.fillRect(Math.round(f.x), Math.round(f.y), f.z > 1.4 ? 2 : 1, f.z > 1.4 ? 2 : 1);
      }
      const ly = Math.round(H * 0.1);
      const lh = drawLogo(c, W / 2, ly, t);
      F().draw(c, 'A SNOWBOUND FOOTBALL GAME', W / 2, ly + lh + 20, '#c8d4ff', { align: 'center', shadow: '#000' });
      if (blink(0.5)) F().draw(c, I().touchSeen ? 'TAP TO START' : 'PRESS FIRE TO START', W / 2, H * 0.62, '#ffffff', { align: 'center', shadow: '#000' });
      // sine scroller
      const sc = 2, adv = 12;
      const baseY = H - 32;
      const startI = Math.floor(this.scroll / adv);
      const off = this.scroll % adv;
      const cols = ['#ff4040', '#ff9a2a', '#ffd23a', '#40ff70', '#40c8ff', '#8a70ff', '#ff70ff'];
      for (let k = 0; k <= Math.ceil(W / adv) + 1; k++) {
        const idx = (startI + k) % SCROLL.length;
        const ch = SCROLL[idx];
        if (ch === ' ') continue;
        const x = Math.round(k * adv - off);
        const y = Math.round(baseY + Math.sin(t * 3 + x * 0.025) * 9);
        c.drawImage(F().glyph(ch, cols[(idx + Math.floor(t * 4)) % cols.length], sc), x, y);
      }
      c.fillStyle = 'rgba(255,255,255,0.15)';
      c.fillRect(0, baseY - 13, W, 1);
      c.fillRect(0, baseY + 26, W, 1);
    },
  };

  // ================= MENU =================
  function startFriendly(twoPlayer) {
    // two players on one touch screen, unless the last input came from keys/pads or two pads are connected
    const touch = twoPlayer && I().touchSeen && I().lastDevice === 'touch' && padCount() < 2;
    G.setScene('teams', { mode: twoPlayer ? '2p' : '1p', touch });
  }

  S.menu = {
    enter() {
      this.t = 0;
      this.rec0 = G.store.get('record', null);
      this.cups0 = G.store.get('cupsWon', 0);
      if (this.sel == null) this.sel = 0;
      G.audio.ensureSong(G.music.jingle);
    },
    items() {
      const its = [
        { label: 'FRIENDLY MATCH', action: () => startFriendly(false) },
        (() => {
          const c = G.cup.load();
          const live = c && c.status === 'playing';
          return { label: live ? 'CONTINUE CUP' : 'BOXING DAY CUP', action: () => (live ? G.setScene('cup') : (G.cup.clear(), G.setScene('teams', { mode: 'cup' }))) };
        })(),
        { label: '2 PLAYERS', action: () => startFriendly(true) },
        { label: 'WATCH A MATCH', action: () => G.setScene('match', demoParams('menu')) },
        { label: 'OPTIONS', action: () => G.setScene('options') },
        { label: 'HOW TO PLAY', action: () => G.setScene('howto') },
        { label: 'CREDITS', action: () => G.setScene('credits') },
        { label: 'CALENDAR', action: () => G.toCalendar && G.toCalendar(false) },
      ];
      if (G.installPrompt && !(G.isStandalone && G.isStandalone())) its.push({ label: 'INSTALL ON HOME SCREEN', action: () => G.promptInstall() });
      return its;
    },
    update(dt) {
      this.t += dt;
      const its = this.items();
      if (its[this.sel].disabled) this.sel = 0;
      runMenu(this, its);
      if (I().menu.back) G.setScene('intro');
    },
    render(c) {
      const W = G.W, H = G.H;
      backdrop(c, this.t);
      const lh = drawLogo(c, W / 2, Math.round(H * 0.07), this.t);
      const its = this.items();
      const y0 = Math.round(H * 0.07 + lh + 26);
      const avail = H - y0 - 16;
      const two = I().touchSeen && avail / its.length < 14;
      this.twoCols = two;
      drawMenu(c, this, its, y0, this.t, menuLineH(avail, two ? Math.ceil(its.length / 2) : its.length), two ? 2 : 1);
      this.treeBox = null; // where the tree is drawn (read by js/eggs.js: Santa hides behind it)
      if (W >= 240) {
        if (!this.treeCv) [this.treeCv, this.treeCtx] = G.makeCanvas(48, 50);
        const tc = this.treeCtx;
        tc.clearRect(0, 0, 48, 50);
        drawXmasTree(tc, 22, 49, this.t);
        const sc = H >= 200 && W >= 300 && !this.twoCols ? 2 : 1;
        this.treeBox = { x: W - G.safe.r - 48 * sc - 6, y: H - 50 * sc - 4, s: sc };
        c.drawImage(this.treeCv, this.treeBox.x, this.treeBox.y, 48 * sc, 50 * sc);
      }
      F().draw(c, 'V' + G.VERSION, W - G.safe.r - 4, 4, '#5a6a98', { align: 'right' });
      const rec = this.rec0, cups = this.cups0;
      if (rec || cups) {
        const txt = (rec ? `W${rec.w} D${rec.d} L${rec.l}` : '') + (cups ? `${rec ? '  ' : ''}CUPS ${cups}` : '');
        F().draw(c, txt, G.safe.l + 4, H - 9, '#5a6a98');
      }
    },
  };

  function padCount() {
    try { return navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean).length : 0; } catch (e) { return 0; }
  }

  // ================= OPTIONS =================
  const LENGTHS = [90, 150, 240, 360];
  const cycle = (arr, v, d) => arr[(arr.indexOf(v) + d + arr.length) % arr.length];
  S.options = {
    enter() { this.t = 0; this.sel = 0; this.freshArm = 0; },
    items() {
      const s = G.settings;
      const lenItem = (d) => { s.halfLen = cycle(LENGTHS, LENGTHS.includes(s.halfLen) ? s.halfLen : 150, d); G.saveSettings(); };
      const difItem = (d) => { s.difficulty = (s.difficulty + d + 4) % 4; G.saveSettings(); };
      const wList = [...G.WEATHER_ORDER, 'random'];
      const wItem = (d) => { s.weather = cycle(wList, wList.includes(s.weather) ? s.weather : 'heavy', d); G.saveSettings(); };
      const its = [
        { label: 'MATCH LENGTH', value: () => `${Math.round((s.halfLen * 2) / 60)} MIN`, left: () => lenItem(-1), right: () => lenItem(1) },
        { label: 'DIFFICULTY', value: () => G.DIFFICULTY[s.difficulty].name, left: () => difItem(-1), right: () => difItem(1) },
        { label: 'ASSIST (1P)', value: () => (s.assist ? 'ON' : 'OFF'), left: () => { s.assist = !s.assist; G.saveSettings(); }, right: () => { s.assist = !s.assist; G.saveSettings(); } },
        { label: 'WEATHER', value: () => (s.weather === 'random' ? 'RANDOM' : G.WEATHER[s.weather].name), left: () => wItem(-1), right: () => wItem(1) },
        { label: 'REPLAYS', value: () => (s.replays ? 'ON' : 'OFF'), left: () => { s.replays = !s.replays; G.saveSettings(); }, right: () => { s.replays = !s.replays; G.saveSettings(); } },
        { label: 'SOUND FX', value: () => (s.sfx ? 'ON' : 'OFF'), left: () => G.audio.setSfx(!s.sfx), right: () => G.audio.setSfx(!s.sfx) },
        { label: 'MUSIC', value: () => (s.music ? 'ON' : 'OFF'), left: () => G.audio.setMusic(!s.music), right: () => G.audio.setMusic(!s.music) },
      ];
      if (I().touchSeen) {
        const tg = () => { s.touchSize = s.touchSize === 'large' ? 'normal' : 'large'; G.saveSettings(); };
        its.push({ label: 'TOUCH BUTTONS', value: () => (s.touchSize === 'large' ? 'LARGE' : 'NORMAL'), left: tg, right: tg });
      }
      if (G.canVibrate()) {
        its.push({ label: 'VIBRATION', value: () => (s.vibrate ? 'ON' : 'OFF'), right: () => { s.vibrate = !s.vibrate; G.saveSettings(); if (s.vibrate) G.vibrate(30); }, left: () => { s.vibrate = !s.vibrate; G.saveSettings(); } });
      }
      if (document.fullscreenEnabled || document.webkitFullscreenEnabled) {
        its.push({ label: 'FULLSCREEN', value: () => (G.isFullscreen() ? 'ON' : 'OFF'), right: () => (G.isFullscreen() ? G.exitFullscreen() : G.goFullscreen()), left: () => (G.isFullscreen() ? G.exitFullscreen() : G.goFullscreen()) });
      }
      its.push({ label: 'COPY REPORT', action: () => G.diag && G.diag.copy() });
      its.push({ label: 'BACK', action: () => G.setScene('menu') });
      const armed = this.freshArm && this.t - this.freshArm < 3;
      its.push({
        label: armed ? 'SURE? TAP AGAIN' : 'START AS NEW PLAYER',
        action: () => { if (armed && G.startFresh) G.startFresh(); else this.freshArm = this.t; },
      });
      for (const it of its) if (!it.action && it.right) it.action = it.right;
      return its;
    },
    update(dt) {
      this.t += dt;
      runMenu(this, this.items());
      if (I().menu.back) { G.audio.back(); G.setScene('menu'); }
    },
    render(c) {
      backdrop(c, this.t);
      F().draw(c, 'OPTIONS', G.W / 2, Math.round(G.H * 0.08), LOGO_GRAD, { scale: 2, align: 'center', shadow: '#000' });
      const its = this.items();
      const y0 = Math.round(G.H * 0.08 + 26);
      const avail = G.H - y0 - 14;
      const two = I().touchSeen && avail / its.length < 18;
      drawMenu(c, this, its, y0, this.t, menuLineH(avail, two ? Math.ceil(its.length / 2) : its.length), two ? 2 : 1);
    },
  };

  // ================= HOW TO PLAY =================
  S.howto = {
    enter() { this.t = 0; },
    update(dt) { this.t += dt; if (I().anyPressed) { G.audio.back(); G.setScene('menu'); } },
    render(c) {
      backdrop(c, this.t, { ground: false });
      const W = G.W;
      F().draw(c, 'HOW TO PLAY', W / 2, 8, LOGO_GRAD, { scale: 2, align: 'center', shadow: '#000' });
      const lines = [
        ['#ffd23a', 'TOUCH'],
        ['#ffffff', 'LEFT SIDE: DRAG TO MOVE'],
        ['#ffffff', 'PASS: PASS / SWAP PLAYER'],
        ['#ffffff', 'SHOOT: HOLD+RELEASE / SLIDE TACKLE'],
        ['#ffffff', 'II TOP RIGHT: PAUSE. YELLOW RING = YOU'],
        ['#ffd23a', 'KEYBOARD'],
        ['#ffffff', 'ARROWS/WASD MOVE  X PASS  C SHOOT'],
        ['#ffffff', '2P: WASD+F/G  VS  ARROWS+./-'],
        ['#ffd23a', '2 PLAYERS ON ONE TABLET'],
        ['#ffffff', 'ONE HALF OF THE SCREEN EACH, SHIRT COLOURS'],
        ['#ffffff', 'ASSIST: RUNS FOR YOU - TAP TO PASS/SHOOT'],
        ['#ffd23a', 'TIPS'],
        ['#c8d4ff', 'STEER AFTER A KICK FOR AFTERTOUCH'],
        ['#c8d4ff', 'HOLD SHOOT AS A PASS ARRIVES = VOLLEY'],
        ['#c8d4ff', 'SHOOT AWAY FROM GOAL = CROSS/LONG BALL'],
        ['#c8d4ff', 'PENALTY: AIM UP/DOWN. AS KEEPER, HOLD'],
        ['#c8d4ff', 'UP/DOWN BEFORE THE KICK TO DIVE'],
        ['#c8d4ff', 'KEEPERS MAY PICK UP BACK-PASSES (1991!)'],
      ];
      const lh = Math.min(13, Math.floor((G.H - 44) / lines.length));
      lines.forEach(([col, txt], i) => F().draw(c, txt, W / 2, 26 + i * lh, col, { align: 'center', shadow: '#000' }));
      if (blink(0.6)) F().draw(c, I().touchSeen ? 'TAP TO RETURN' : 'PRESS ANY KEY', W / 2, G.H - 10, '#ffd23a', { align: 'center', shadow: '#000' });
    },
  };

  // ================= CREDITS =================
  const CREDITS = [
    ['#ffd23a', 2, "BOXING DAY '91"],
    ['#c8d4ff', 1, 'A SNOWBOUND FOOTBALL GAME'],
    null,
    ['#8090c8', 1, 'CODE, PIXELS AND CHIPTUNES'],
    ['#ffffff', 2, 'CLAUDE'],
    null,
    ['#8090c8', 1, 'MADE AS A CHRISTMAS PRESENT FOR'],
    ['#ffffff', 2, NAME || 'YOU'],
    null,
    ['#8090c8', 1, 'MUSIC (ALL TRADITIONAL)'],
    ['#ffffff', 1, 'JINGLE BELLS - J. PIERPONT, 1857'],
    ['#ffffff', 1, 'WE WISH YOU A MERRY CHRISTMAS'],
    ['#ffffff', 1, '... AND ONE MORE, IF YOU FIND IT'],
    null,
    ['#8090c8', 1, 'QUALITY CONTROL'],
    ['#ffffff', 1, 'A VERY PICKY TESTER'],
    null,
    ['#8090c8', 1, 'SPECIAL THANKS'],
    ['#ffffff', 1, 'THE GROUNDSTAFF WITH THE BRUSHES'],
    ['#ffffff', 1, 'THE REFEREE IN THE RED SUIT'],
    ['#ffffff', 1, 'THE SNOWMEN BEHIND THE GOALS'],
    ['#ffffff', 1, 'EVERYONE WHO EVER WAITED FOR DISK 2'],
    null,
    ['#8090c8', 1, 'INSPIRED BY THE GREAT 16-BIT'],
    ['#8090c8', 1, 'FOOTBALL GAMES OF THE EARLY 90S'],
    null, null,
    ['#40ff70', 2, KAL.t('GOD JUL!', 'MERRY CHRISTMAS!')],
    ['#c8d4ff', 1, 'TRONDHEIM / DECEMBER 2026'],
  ];
  S.credits = {
    enter() { this.t = 0; G.audio.ensureSong(G.music.jingle); },
    update(dt) {
      this.t += dt;
      if (this.t > 0.4 && I().anyPressed) { G.audio.back(); G.setScene('menu'); }
    },
    render(c) {
      const W = G.W, H = G.H, t = this.t;
      c.fillStyle = '#000';
      c.fillRect(0, 0, W, H);
      for (let i = 0; i < 3; i++) copperBar(c, H * 0.5 + Math.sin(t * 1.2 + i * 2.1) * H * 0.35 - 5, 10, [200, 280, 45][i], 0.3);
      ensureFlakes();
      c.fillStyle = 'rgba(255,255,255,0.8)';
      for (const f of flakes) {
        f.y += f.z * 0.3; if (f.y > H) { f.y = -2; f.x = Math.random() * W; }
        c.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
      }
      // scrolling text
      let total = 0;
      for (const l of CREDITS) total += l ? (l[1] === 2 ? 18 : 11) : 10;
      const speed = 16;
      const off = (t * speed) % (total + H);
      let y = H - off;
      for (const l of CREDITS) {
        const h = l ? (l[1] === 2 ? 18 : 11) : 10;
        if (l && y > -h && y < H) F().draw(c, l[2], W / 2, Math.round(y), l[0], { align: 'center', scale: l[1], shadow: '#000' });
        y += h;
      }
      // fade bars top and bottom
      for (let i = 0; i < 12; i++) {
        c.fillStyle = `rgba(0,0,0,${1 - i / 12})`;
        c.fillRect(0, i, W, 1);
        c.fillRect(0, H - 1 - i, W, 1);
      }
      if (blink(0.6)) F().draw(c, I().touchSeen ? 'TAP TO RETURN' : 'PRESS ANY KEY', W - G.safe.r - 4, H - 9, '#5a6a98', { align: 'right' });
    },
  };

  // ================= TEAM SELECT =================
  S.teams = {
    enter(p) {
      this.t = 0;
      this.mode = p.mode || '1p';
      this.touch = !!p.touch;
      this.step = 0;
      this.picks = [];
      const last = G.store.get('lastTeam', 'ARS');
      this.cursor = Math.max(0, G.TEAMS.findIndex((t) => t.id === last));
    },
    title() {
      if (this.mode === 'cup') return 'CUP - CHOOSE YOUR TEAM';
      if (this.mode === '2p' && this.touch) return this.step === 0 ? 'PLAYER 1 (LEFT) TEAM' : 'PLAYER 2 (RIGHT) TEAM';
      if (this.mode === '2p') return this.step === 0 ? 'PLAYER 1 TEAM' : 'PLAYER 2 TEAM';
      return this.step === 0 ? 'CHOOSE YOUR TEAM' : 'CHOOSE OPPONENT';
    },
    choose(i) {
      const team = G.TEAMS[i];
      if (this.picks.includes(team)) { G.audio.back(); return; }
      G.audio.select();
      this.picks.push(team);
      if (this.step === 0) G.store.set('lastTeam', team.id);
      if (this.mode === 'cup') { G.cup.create(team.id); G.setScene('cup'); return; }
      this.step++;
      if (this.step >= 2) {
        G.setScene('prematch', { home: this.picks[0], away: this.picks[1], mode: this.mode, touch: this.touch });
      } else {
        // move cursor somewhere else for the opponent
        this.cursor = (this.cursor + 11) % G.TEAMS.length;
      }
    },
    update(dt) {
      this.t += dt;
      const m = I().menu, n = G.TEAMS.length, rows = Math.ceil(n / 2);
      let col = this.cursor >= rows ? 1 : 0, row = this.cursor % rows;
      if (m.up) { row = (row + rows - 1) % rows; G.audio.blip(); }
      if (m.down) { row = (row + 1) % rows; G.audio.blip(); }
      if (m.left || m.right) { col = 1 - col; G.audio.blip(); }
      this.cursor = Math.min(n - 1, col * rows + row);
      if (m.ok) { this.choose(this.cursor); return; }
      if (m.back || (this.backRect && tapIn(this.backRect))) {
        G.audio.back();
        if (this.step === 0) G.setScene('menu'); else { this.step--; this.picks.pop(); }
        return;
      }
      if (this.randRect && tapIn(this.randRect)) {
        const avail = G.TEAMS.map((t, i) => i).filter((i) => !this.picks.includes(G.TEAMS[i]));
        this.choose(G.pick(avail));
        return;
      }
      if (this.cellRects) for (let i = 0; i < this.cellRects.length; i++) if (tapIn(this.cellRects[i])) { this.cursor = i; this.choose(i); return; }
    },
    render(c) {
      const W = G.W, H = G.H;
      backdrop(c, this.t, { ground: false });
      const title = this.title();
      F().draw(c, title, W / 2, 5, LOGO_GRAD, { align: 'center', shadow: '#000', scale: H >= 200 && F().width(title, 2) < W - 8 ? 2 : 1 });
      const n = G.TEAMS.length, rows = Math.ceil(n / 2);
      const top = 24, bottom = H - G.safe.b - 16;
      const rh = Math.max(11, Math.floor((bottom - top) / rows));
      const colW = Math.floor((W - G.safe.l - G.safe.r - 12) / 2);
      this.cellRects = [];
      for (let i = 0; i < n; i++) {
        const team = G.TEAMS[i];
        const col = i >= rows ? 1 : 0, row = i % rows;
        const x = G.safe.l + 6 + col * colW, y = top + row * rh;
        const taken = this.picks.includes(team);
        if (i === this.cursor) copperBarRect(c, x, y - 1, colW - 4, rh - 1, (this.t * 50) % 360);
        else { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x, y - 1, colW - 4, rh - 1); }
        c.drawImage(G.sprites.shirtIcon(team.kit), x + 2, y + Math.floor((rh - 10) / 2));
        F().draw(c, team.name, x + 14, y + Math.floor((rh - 8) / 2), taken ? '#556' : i === this.cursor ? '#ffffff' : '#dfe6ff');
        if (colW > 150 && !taken) F().draw(c, '*'.repeat(team.rating), x + colW - 8, y + Math.floor((rh - 8) / 2), '#ffd23a', { align: 'right' });
        if (taken) F().draw(c, this.mode === '2p' ? 'P1' : 'YOU', x + colW - 8, y + Math.floor((rh - 8) / 2), '#40ff70', { align: 'right' });
        this.cellRects.push({ x, y: y - 1, w: colW - 4, h: rh });
      }
      // footer buttons
      const fy = H - G.safe.b - 13;
      this.backRect = button(c, 'BACK', G.safe.l + 6, fy, 44);
      this.randRect = button(c, 'RANDOM', W - G.safe.r - 62, fy, 56);
    },
  };

  function copperBarRect(c, x, y, w, h, hue) {
    for (let i = 0; i < h; i++) {
      const k = Math.sin((i + 0.5) / h * Math.PI);
      c.fillStyle = `hsl(${hue},80%,${Math.round(14 + k * 40)}%)`;
      c.fillRect(x, y + i, w, 1);
    }
  }

  function button(c, label, x, y, w, hot, h = 11) {
    c.fillStyle = hot ? '#2a6ad8' : 'rgba(20,30,70,0.85)';
    c.fillRect(x, y, w, h);
    c.fillStyle = '#8aa0e0';
    c.fillRect(x, y, w, 1);
    c.fillStyle = '#0a1030';
    c.fillRect(x, y + h - 1, w, 1);
    F().draw(c, label, x + w / 2, y + Math.floor((h - 7) / 2), '#ffffff', { align: 'center' });
    return { x: x - 4, y: y - 6, w: w + 8, h: h + 12 };
  }
  G.uiButton = button;

  // ================= PRE-MATCH =================
  function weatherFor(setting) {
    if (setting === 'random') return G.pick(G.WEATHER_ORDER);
    return setting;
  }

  const TIPS = [
    'TIP: HOLD SHOOT LONGER FOR A HARDER SHOT',
    'TIP: STEER RIGHT AFTER A KICK TO CURL IT',
    'TIP: SHOOT AWAY FROM GOAL TO CROSS',
    'TIP: HOLD SHOOT AS A PASS ARRIVES TO VOLLEY',
    'TIP: AIM UP OR DOWN WHEN YOU SHOOT',
    'TIP: SLIDE FROM THE FRONT, NOT FROM BEHIND',
    'TIP: KEEPERS HATE LOW SHOTS TO THE CORNERS',
    'TIP: THE LINES DISAPPEAR UNDER HEAVY SNOW',
    'TIP: JUNIOR LEVEL IS PERFECT FOR SMALL HANDS',
  ];

  S.prematch = {
    enter(p) {
      this.t = 0;
      this.tip = G.pick(TIPS);
      this.p = p;
      this.weather = p.mode === 'cup' ? p.weather : weatherFor(G.settings.weather);
      this.att = 18000 + Math.floor(Math.random() * 24000);
      const kits = G.chooseKits(p.home, p.away);
      this.kits = kits;
      this.homeNames = G.squadNames(p.home, true);
      this.awayNames = G.squadNames(p.away, false);
      this.assistRects = [];
    },
    /** ASSIST switches: one per human player (2P: remembered per player) */
    assistSlots() {
      const s = G.settings;
      if (this.p.mode === '2p') {
        return [0, 1].map((i) => ({
          i,
          get: () => !!(s.assist2 && s.assist2[i]),
          set: (v) => { s.assist2 = [!!(s.assist2 && s.assist2[0]), !!(s.assist2 && s.assist2[1])]; s.assist2[i] = v; G.saveSettings(); },
        }));
      }
      return [{ i: 0, get: () => !!s.assist, set: (v) => { s.assist = v; G.saveSettings(); } }];
    },
    update(dt) {
      this.t += dt;
      if (this.t < 0.4) return;
      const m = I().menu;
      if (m.back || (this.backRect && tapIn(this.backRect))) {
        G.audio.back();
        if (this.p.mode === 'cup') G.setScene('cup'); else G.setScene('teams', { mode: this.p.mode, touch: this.p.touch });
        return;
      }
      const slots = this.assistSlots();
      for (const r of this.assistRects) {
        if (tapIn(r)) { const sl = slots[r.i]; sl.set(!sl.get()); G.audio.blip(); return; }
      }
      if (m.left || m.right) {
        const sl = slots[m.right && slots.length > 1 ? 1 : 0];
        sl.set(!sl.get()); G.audio.blip();
        return;
      }
      if (m.ok || anyTap()) {
        G.audio.select();
        const cup = this.p.mode === 'cup', two = this.p.mode === '2p';
        G.setScene('match', {
          home: this.p.home, away: this.p.away,
          humanHome: 0, humanAway: two ? 1 : -1,
          twoPlayer: two, touch2p: two && !!this.p.touch,
          assist: [slots[0].get(), two && slots[1].get()],
          weather: this.weather, halfLen: G.settings.halfLen, difficulty: G.settings.difficulty,
          cup, needWinner: cup,
        });
      }
    },
    render(c) {
      const W = G.W, H = G.H, t = this.t;
      backdrop(c, t);
      const cupMode = this.p.mode === 'cup';
      F().draw(c, cupMode ? G.cup.ROUNDS[this.p.round] : 'BOXING DAY', W / 2, 5, LOGO_GRAD, { scale: 2, align: 'center', shadow: '#000' });
      F().draw(c, cupMode ? 'BOXING DAY CUP - 26 DECEMBER 1991' : 'THURSDAY 26 DECEMBER 1991 - KO 3.00PM', W / 2, 22, '#c8d4ff', { align: 'center' });
      // team banners
      const h = this.p.home, a = this.p.away;
      const midY = 40;
      const look = (kit) => ({ kit, skin: G.SKINS[0], hair: G.HAIRS[1], keeper: false });
      const hs = G.sprites.get(look(this.kits.home), 'run', 'r', Math.floor(t * 6) % 4);
      const as = G.sprites.get(look(this.kits.away), 'run', 'l', Math.floor(t * 6 + 2) % 4);
      c.imageSmoothingEnabled = false;
      c.drawImage(hs, W * 0.25 - 19, midY - 4, 38, 40);
      c.drawImage(as, W * 0.75 - 19, midY - 4, 38, 40);
      F().draw(c, h.name, W * 0.25, midY + 40, '#ffffff', { align: 'center', shadow: '#000' });
      F().draw(c, a.name, W * 0.75, midY + 40, '#ffffff', { align: 'center', shadow: '#000' });
      F().draw(c, 'V', W / 2, midY + 12, '#ffd23a', { align: 'center', scale: 3, shadow: '#000' });
      if (this.p.mode === '2p') {
        F().draw(c, 'P1', W * 0.25 - 24, midY + 10, '#ffd21a', { align: 'right', scale: 2, shadow: '#000' });
        F().draw(c, 'P2', W * 0.75 + 24, midY + 10, '#3ee0ff', { scale: 2, shadow: '#000' });
      }
      // assist switches under the human team(s)
      this.assistRects = [];
      for (const sl of this.assistSlots()) {
        const on = sl.get(), bw = 84, cx = sl.i ? W * 0.75 : W * 0.25;
        const r = button(c, on ? 'ASSIST: ON' : 'ASSIST: OFF', Math.round(cx - bw / 2), midY + 50, bw, on, 13);
        r.i = sl.i;
        this.assistRects.push(r);
      }
      // squads (if room)
      const ly = midY + 70;
      const lines = Math.min(11, Math.floor((H - ly - 52) / 8));
      if (lines >= 6) {
        for (let i = 0; i < lines; i++) {
          const idx = [0, 1, 4, 2, 3, 5, 6, 7, 8, 9, 10][i];
          const num = [1, 2, 3, 5, 6, 7, 4, 8, 11, 9, 10][i];
          F().draw(c, `${num} ${this.homeNames[idx]}`, W * 0.25, ly + i * 8, i === 9 ? '#ffd23a' : '#9fb0e0', { align: 'center' });
          F().draw(c, `${num} ${this.awayNames[idx]}`, W * 0.75, ly + i * 8, '#9fb0e0', { align: 'center' });
        }
      }
      const iy = H - G.safe.b - 46;
      const tw = F().width(this.tip) + 10;
      c.fillStyle = 'rgba(4,8,30,0.8)';
      c.fillRect(Math.round(W / 2 - tw / 2), H - G.safe.b - 15, tw, 12);
      F().draw(c, this.tip, W / 2, H - G.safe.b - 12, '#8fe08f', { align: 'center' });
      F().draw(c, `WEATHER: ${G.WEATHER[this.weather].name}`, W / 2, iy, '#ffffff', { align: 'center', shadow: '#000' });
      F().draw(c, `ATTENDANCE: ${this.att.toLocaleString('en-GB')}`, W / 2, iy + 9, '#c8d4ff', { align: 'center', shadow: '#000' });
      if (blink(0.5)) F().draw(c, I().touchSeen ? 'TAP TO KICK OFF' : 'PRESS FIRE TO KICK OFF', W / 2, iy + 21, '#ffd23a', { align: 'center', shadow: '#000' });
      this.backRect = button(c, 'BACK', G.safe.l + 6, 4, 40);
    },
  };

  // ================= MATCH =================
  function demoParams(from) {
    const a = G.pick(G.TEAMS);
    let b;
    do { b = G.pick(G.TEAMS); } while (b === a);
    return { home: a, away: b, humanHome: -1, humanAway: -1, demo: true, weather: G.pick(['light', 'heavy', 'blizzard']), halfLen: 60, difficulty: 2, from };
  }

  S.match = {
    enter(p) {
      this.p = p;
      this.t = 0;
      G.input.twoPlayer = !!p.twoPlayer;
      // while the controls guide is showing, let the newcomer kick off
      if (!p.demo && p.humanHome === 0 && G.store.get('guideSeen', 0) < 3) p.humanKicksOff = true;
      this.M = G.createMatch(p);
      this.V = G.createMatchView(this.M);
      if (!p.demo) {
        const mode = p.twoPlayer ? (p.touch2p ? '2P-touch' : '2P-keys') : p.cup ? '1P-cup' : '1P';
        G.log(`match ${p.home.id}-${p.away.id} ${mode} ${G.DIFFICULTY[p.difficulty == null ? 2 : p.difficulty].name} ${p.weather} assist ${(p.assist || []).map((a) => (a ? 1 : 0)).join('/') || '0'}`);
      }
      G.input.touchLayout = p.demo ? null : this.V.touchLayout;
      G.audio.fadeOutSong(1.2);
      G.audio.crowdStart();
      G.wakeLock.acquire();
      this.whistled = false;
      this.paused = false;
      this.psel = 0;
    },
    exit() {
      G.input.touchLayout = null;
      G.input.twoPlayer = false;
      G.input.STICK_RS = null;
      G.audio.crowdStop();
      G.wakeLock.release();
    },
    onHide() {
      const M = this.M;
      if (this.p.demo || !M || M.state === 'halftime' || M.state === 'fulltime') return;
      this.paused = true; M.paused = true; this.pausedAt = this.t; this.pauseState = { sel: 0 };
      G.log('auto-pause (app hidden)');
    },
    onPortrait() {
      if (!this.p.demo && this.M.state !== 'halftime' && this.M.state !== 'fulltime' && !this.paused) { this.paused = true; G.log('auto-pause (portrait)'); }
    },
    pauseItems() {
      return [
        { label: 'RESUME', action: () => { this.paused = false; this.M.paused = false; G.log('resume'); } },
        { label: 'SOUND FX: ' + (G.settings.sfx ? 'ON' : 'OFF'), action: () => G.audio.setSfx(!G.settings.sfx) },
        { label: 'COPY REPORT', action: () => G.diag && G.diag.copy() },
        {
          label: this.quitArm && this.t - this.quitArm < 2.5 ? 'REALLY QUIT? TAP AGAIN' : 'QUIT MATCH',
          action: () => {
            if (this.quitArm && this.t - this.quitArm < 2.5) G.setScene('menu');
            else this.quitArm = this.t;
          },
        },
      ];
    },
    update(dt) {
      const M = this.M;
      this.t += dt;
      const inp = I();
      if (this.p.demo) {
        if (inp.anyPressed && this.t > 0.5) { G.setScene(this.p.from === 'intro' ? 'intro' : 'menu'); return; }
      }
      if (this.paused) {
        M.paused = true;
        if (inp.menu.pause && this.t - (this.pausedAt || 0) > 0.2) { this.paused = false; M.paused = false; G.log('resume'); return; }
        runMenu(this.pauseState || (this.pauseState = {}), this.pauseItems());
        return;
      }
      if (!this.p.demo) {
        const pr = this.V.pauseRect;
        if (inp.menu.pause || (pr && tapIn(pr))) {
          this.paused = true; M.paused = true; this.pausedAt = this.t; this.pauseState = { sel: 0 };
          G.log('pause');
          G.audio.blip();
          return;
        }
      }
      if (!this.whistled && this.t > 0.6) { this.whistled = true; M.kickoffWhistle(); }
      if (this.t < 0.6) return;
      if (M.state === 'replay' && (inp.menu.ok || anyTap() || inp.pads[0].aP || inp.pads[0].bP) && M.stateT > 0.3) { M.skipReplay(); return; }
      if (M.state === 'halftime') {
        M.update(dt);
        if (M.stateT > 1.2 && (inp.menu.ok || anyTap() || M.stateT > (this.p.touch2p ? 15 : 8) || this.p.demo)) M.startSecondHalf();
        return;
      }
      if (M.state === 'prepens') {
        M.update(dt);
        if (M.stateT > 1.5 && (inp.menu.ok || anyTap() || M.stateT > 4)) M.startShootout();
        return;
      }
      if (M.state === 'fulltime') {
        M.update(dt);
        if (M.stateT > 1.5 && (inp.menu.ok || anyTap() || M.stateT > 10 || (this.p.demo && M.stateT > 3))) {
          if (this.p.demo) G.setScene(this.p.from === 'intro' ? 'intro' : 'menu');
          else G.setScene('result', { M, cup: this.p.cup });
        }
        return;
      }
      M.update(dt);
    },
    render(c) {
      const M = this.M;
      this.V.render(c);
      const W = G.W, H = G.H;
      if (this.p.demo) {
        if (blink(0.7)) F().draw(c, I().touchSeen ? 'DEMO - TAP TO EXIT' : 'DEMO - PRESS ANY KEY', W / 2, H - G.safe.b - 24, '#ffffff', { align: 'center', shadow: '#000' });
      }
      if (M.state === 'halftime' || M.state === 'fulltime') this.drawScoreboard(c, M.state === 'halftime' ? 'HALF TIME' : 'FULL TIME');
      if (this.paused) {
        c.fillStyle = 'rgba(0,0,20,0.7)';
        c.fillRect(0, 0, W, H);
        F().draw(c, 'PAUSED', W / 2, H * 0.22, LOGO_GRAD, { scale: 3, align: 'center', shadow: '#000' });
        drawMenu(c, this.pauseState || (this.pauseState = { sel: 0 }), this.pauseItems(), Math.round(H * 0.42), this.t, I().touchSeen ? 22 : 16);
      }
    },
    drawScoreboard(c, title) {
      const M = this.M, W = G.W, H = G.H;
      const bw = Math.min(W - 20, 260), bh = Math.min(H - 30, 120);
      const x = Math.round(W / 2 - bw / 2), y = Math.round(H / 2 - bh / 2);
      c.fillStyle = 'rgba(0,0,30,0.82)';
      c.fillRect(x, y, bw, bh);
      copperBar(c, y, 2, 45);
      c.fillStyle = '#8aa0e0'; c.fillRect(x, y + bh - 1, bw, 1);
      F().draw(c, title, W / 2, y + 6, LOGO_GRAD, { scale: 2, align: 'center', shadow: '#000' });
      const t0 = M.teams[0], t1 = M.teams[1];
      F().draw(c, t0.def.name, W / 2 - 14, y + 30, '#ffffff', { align: 'right' });
      F().draw(c, t1.def.name, W / 2 + 14, y + 30, '#ffffff');
      F().draw(c, `${t0.score}-${t1.score}`, W / 2, y + 30, '#ffd23a', { align: 'center' });
      const pens = M.pens();
      if (pens && M.so.done) F().draw(c, `PENALTIES ${pens[0]}-${pens[1]}`, W / 2, y + 40, '#40ff70', { align: 'center' });
      let ly = y + (pens ? 52 : 44);
      const g0 = M.goals.filter((g) => g.team === 0), g1 = M.goals.filter((g) => g.team === 1);
      const rows = Math.max(g0.length, g1.length);
      for (let i = 0; i < Math.min(rows, 6); i++) {
        if (g0[i]) F().draw(c, `${g0[i].name}${g0[i].own ? ' OG' : ''} ${g0[i].min}'`, W / 2 - 14, ly, '#c8d4ff', { align: 'right' });
        if (g1[i]) F().draw(c, `${g1[i].name}${g1[i].own ? ' OG' : ''} ${g1[i].min}'`, W / 2 + 14, ly, '#c8d4ff');
        ly += 9;
      }
      if (title === 'HALF TIME' && this.p.touch2p) {
        F().draw(c, 'CHANGE ENDS - SWAP SEATS!', W / 2, y + bh - 23, blink(0.4) ? '#ffd23a' : '#ffffff', { align: 'center', shadow: '#000' });
      } else if (title === 'HALF TIME') {
        const note = M.lineVis < 0.85 ? 'GROUNDSTAFF SWEEP THE LINES' : 'FLOODLIGHTS ON FOR THE 2ND HALF';
        F().draw(c, note, W / 2, y + bh - 22, '#8fe08f', { align: 'center' });
      }
      if (M.stateT > 1.5 && blink(0.5) && !this.p.demo) F().draw(c, I().touchSeen ? 'TAP TO CONTINUE' : 'PRESS FIRE', W / 2, y + bh - 12, '#ffffff', { align: 'center' });
    },
  };

  // ================= RESULT =================
  S.result = {
    enter(p) {
      this.t = 0;
      this.M = p.M;
      this.cup = !!p.cup;
      this.motm = p.M.manOfMatch ? p.M.manOfMatch() : null;
      const M = this.M;
      this.twoP = M.teams.every((t) => t.human >= 0);
      const h = this.twoP ? null : M.teams.find((t) => t.human === 0);
      const w = M.winner();
      this.won = h && w === h.i;
      this.drew = h && w === -1;
      this.winIdx = w;
      if (this.cup) {
        const c = G.cup.load();
        if (c && c.status === 'playing') this.cupState = G.cup.record(c, M);
      }
      if (this.won) G.audio.playSong(G.music.fanfare);
      if (h) {
        const rec = G.store.get('record', { w: 0, d: 0, l: 0 });
        if (this.won) rec.w++; else if (this.drew) rec.d++; else rec.l++;
        G.store.set('record', rec);
        this.rec = rec;
      }
    },
    update(dt) {
      this.t += dt;
      if (this.t > 1 && this.rematchRect && tapIn(this.rematchRect)) { this.rematch(); return; }
      if (this.t > 1 && !this.cup && (I().menu.left || I().menu.right)) { this.rematch(); return; }
      if (this.t > 1 && (I().menu.ok || anyTap() || I().menu.back)) {
        G.audio.select();
        if (this.cupState && this.cupState.status === 'won') { G.setScene('trophy', { id: this.cupState.my }); return; }
        G.audio.stopSong();
        G.setScene(this.cup ? 'cup' : 'menu');
      }
    },
    render(c) {
      const M = this.M, W = G.W, H = G.H, t = this.t;
      backdrop(c, t);
      let head = this.won ? 'YOU WIN!' : this.drew ? 'A DRAW' : M.teams.some((x) => x.human === 0) ? 'YOU LOSE' : 'FULL TIME';
      if (this.twoP) head = this.winIdx < 0 ? 'A DRAW' : `PLAYER ${this.winIdx + 1} WINS!`;
      if (this.cupState) head = this.cupState.status === 'out' ? 'KNOCKED OUT' : this.cupState.status === 'won' ? 'CUP WINNERS!' : 'THROUGH!';
      F().draw(c, head, W / 2, 6, LOGO_GRAD, { scale: 3, align: 'center', shadow: '#000', wave: this.won ? (i) => Math.round(Math.sin(t * 6 + i) * 2) : null });
      const t0 = M.teams[0], t1 = M.teams[1];
      c.drawImage(G.sprites.shirtIcon(t0.kit, 2), W / 2 - 112, 33);
      c.drawImage(G.sprites.shirtIcon(t1.kit, 2), W / 2 + 94, 33);
      F().draw(c, t0.def.id, W / 2 - 62, 36, '#ffffff', { align: 'center', scale: 2 });
      F().draw(c, t1.def.id, W / 2 + 62, 36, '#ffffff', { align: 'center', scale: 2 });
      F().draw(c, `${t0.score} - ${t1.score}`, W / 2, 36, '#ffd23a', { align: 'center', scale: 2 });
      const pens = M.pens();
      if (pens && M.so.done) F().draw(c, `PENALTIES ${pens[0]}-${pens[1]}`, W / 2, 52, '#40ff70', { align: 'center' });
      const tot = M.stats.poss[0] + M.stats.poss[1] || 1;
      const p0 = Math.round((M.stats.poss[0] / tot) * 100);
      const rows = [
        ['POSSESSION', `${p0}%`, `${100 - p0}%`],
        ['SHOTS', M.stats.shots[0], M.stats.shots[1]],
        ['ON TARGET', M.stats.onTarget[0], M.stats.onTarget[1]],
        ['CORNERS', M.stats.corners[0], M.stats.corners[1]],
        ['FOULS', M.stats.fouls[0], M.stats.fouls[1]],
      ];
      let y = pens ? 64 : 60;
      for (const r of rows) {
        F().draw(c, String(r[1]), W / 2 - 60, y, '#ffffff', { align: 'center' });
        F().draw(c, r[0], W / 2, y, '#9fb0e0', { align: 'center' });
        F().draw(c, String(r[2]), W / 2 + 60, y, '#ffffff', { align: 'center' });
        y += 10;
      }
      y += 4;
      // scorers, one column per team (so nothing is dropped on short screens)
      const room = Math.max(1, Math.floor((H - G.safe.b - 58 - y) / 9) + 1);
      for (const side of [0, 1]) {
        const gs = M.goals.filter((g) => g.team === side);
        const shown = gs.length > room ? gs.slice(0, room - 1) : gs;
        shown.forEach((g, i) => F().draw(c, `${g.name}${g.own ? ' (OG)' : ''} ${g.min}'`, W / 2 + (side ? 60 : -60), y + i * 9, '#c8d4ff', { align: 'center' }));
        if (gs.length > room) F().draw(c, `+${gs.length - shown.length} MORE`, W / 2 + (side ? 60 : -60), y + shown.length * 9, '#8090c8', { align: 'center' });
      }
      if (this.motm) {
        const p = this.motm;
        const my = H - G.safe.b - 44;
        const txt = `MAN OF THE MATCH: ${p.num} ${p.name} (${p.team.def.id})`;
        const w = F().width(txt) + 22;
        const x = Math.round(W / 2 - w / 2);
        c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(x, my - 3, w, 13);
        // medal
        c.fillStyle = '#d4202a'; c.fillRect(x + 4, my - 2, 2, 4); c.fillStyle = '#1f4fb3'; c.fillRect(x + 6, my - 2, 2, 4);
        c.fillStyle = '#ffd23a'; c.fillRect(x + 4, my + 2, 4, 4); c.fillStyle = '#fff6b0'; c.fillRect(x + 5, my + 3, 1, 1);
        F().draw(c, txt, x + 14, my, '#ffd23a');
      }
      if (this.rec) F().draw(c, `YOUR RECORD  W${this.rec.w} D${this.rec.d} L${this.rec.l}`, W / 2, H - G.safe.b - 30, '#8fe08f', { align: 'center', shadow: '#000' });
      if (t > 1 && blink(0.5)) F().draw(c, I().touchSeen ? 'TAP TO CONTINUE' : 'PRESS FIRE', W / 2, H - G.safe.b - 20, '#ffd23a', { align: 'center', shadow: '#000' });
      this.rematchRect = null;
      if (!this.cup && t > 1) this.rematchRect = button(c, I().touchSeen ? 'REMATCH' : 'REMATCH (<>)', W - G.safe.r - 74, H - G.safe.b - 22, 68, false, 15);
    },
    rematch() {
      const M = this.M;
      G.audio.select();
      G.audio.stopSong();
      G.setScene('prematch', { home: M.opts.home, away: M.opts.away, mode: M.teams.every((x) => x.human >= 0) ? '2p' : '1p', touch: !!M.opts.touch2p });
    },
  };
})();
