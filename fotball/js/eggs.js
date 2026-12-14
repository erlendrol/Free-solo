'use strict';
/*
 * Hidden extras ("påskeegg"). Browser only: the headless node tools never load this file.
 * Everything hooks in from the outside (wrapping scene methods / G.sprites.get / G.audio.kick) plus
 * three tiny commented hooks in scenes.js (logo + tree position) and matchview.js (drawBall).
 *
 *  1. LOGO WORDS   tap letters of the menu logo (or type them): BIG = big heads, DING = jingle-bell ball
 *  2. GURU         tap the version number 5x (or type GURU): Amiga "Guru Meditation", then carries on
 *  3. SANTA        tap the Christmas tree on the menu (or type HOHO): Father Christmas peeks out
 *  4. THE CABIN    hold a finger on the tree (or type VEDOVN): a cosy Julelandsby cabin with a wood stove
 *  5. HAT-TRICK    ROLSETH scores three in a match: he earns a nisselue (Santa hat) for the rest of it
 */
(function () {
  const G = window.G;
  const S = G.scenes;
  const I = () => G.input;
  const F = () => G.font;
  const GRAD = ['#ffffff', '#fff0b0', '#ffd23a', '#ff9a2a', '#ff5a1a', '#d8301a', '#a01a10'];
  const now = () => performance.now() / 1000;
  const inRect = (p, r) => !!r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  const tapIn = (r) => I().taps.some((t) => inRect(t, r));

  const saved = G.store.get('eggs', {}) || {};
  const E = (G.eggs = {
    on: { big: !!saved.big, ding: !!saved.ding },
    ban: null, // Amiga-style announcement box
    santa: null, // Father Christmas peeking out from behind the tree
    parts: [], // snow falling off the tree
    hops: {}, // logo letters hopping when tapped
    vTaps: [], // taps on the version number
    vFlash: 0,
    fade: null, // fade-out before switching scene
    queue: null, // action requested from a key handler, run inside the game loop
  });
  const save = () => G.store.set('eggs', { big: E.on.big, ding: E.on.ding });

  // ================= sounds (all go through the SFX bus, so SOUND FX: OFF silences them) =================
  function snd(fn) {
    const A = G.audio;
    if (!A.ok()) return;
    try { fn(A, A.ctx.currentTime); } catch (e) { /* never let a sound break the game */ }
  }
  function voice(A, t, f0, dur, vol) {
    // a tiny formant "HO": sawtooth through two band-passes (o-vowel) plus a breathy H
    const c = A.ctx;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 1.08, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.92, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.setValueAtTime(vol, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [fr, q, v] of [[470, 3, 1], [820, 4, 0.55]]) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = q;
      const gg = c.createGain(); gg.gain.value = v;
      o.connect(bp); bp.connect(gg); gg.connect(g);
    }
    g.connect(A.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
    A._noise(t, 0.07, 'bandpass', 1700, 0.8, vol * 0.18);
  }
  const sHoHoHo = () => snd((A, t) => {
    voice(A, t, 132, 0.2, 0.9);
    voice(A, t + 0.26, 124, 0.2, 0.9);
    voice(A, t + 0.52, 110, 0.42, 0.95);
  });
  const sSleigh = () => snd((A, t) => {
    for (let i = 0; i < 6; i++) {
      const tt = t + i * 0.055 + Math.random() * 0.02;
      A._noise(tt, 0.09, 'bandpass', 6800 + Math.random() * 1500, 3, 0.16);
      A._tone(tt, 'sine', G.pick([2637, 3136, 3520]), 0, 0.12, 0.025);
    }
  });
  const sCheat = (up) => snd((A, t) => {
    const n = [523, 659, 784, 1047, 1319];
    if (!up) n.reverse();
    n.forEach((f, i) => A._tone(t + i * 0.065, 'p25', f, f, 0.09, 0.08));
  });
  const sBell = (power) => snd((A, t) => {
    const v = 0.05 + Math.min(1, power) * 0.07;
    A._tone(t, 'sine', 1760, 1752, 0.55, v);
    A._tone(t, 'sine', 4840, 4830, 0.16, v * 0.3);
    A._noise(t, 0.06, 'bandpass', 7000, 2.5, v * 0.9);
  });
  const sCrackle = (vol) => snd((A, t) => {
    A._noise(t, 0.008 + Math.random() * 0.025, 'highpass', 2200 + Math.random() * 4000, 0.7, vol);
    if (Math.random() < 0.25) A._tone(t, 'sine', 140, 60, 0.05, vol * 0.7);
  });
  E.sounds = { hoho: sHoHoHo, sleigh: sSleigh, cheat: sCheat, bell: sBell, crackle: sCrackle }; // handy for tests

  // ================= announcement box (classic cheat message) =================
  E.banner = function (title, line) { E.ban = { title, line, t: 0, max: 2.8 }; };
  function drawBanner(c) {
    const b = E.ban;
    if (!b) return;
    const W = G.W, H = G.H, t = b.t;
    const bw = Math.min(W - 8, Math.max(F().width(b.title, 2), F().width(b.line)) + 28), bh = 40;
    const open = Math.max(0, Math.min(1, t / 0.15, (b.max - t) / 0.2));
    const h = Math.max(2, Math.round(bh * open));
    const x = Math.round(W / 2 - bw / 2), y = Math.round(H * 0.52 - h / 2);
    c.fillStyle = '#00000e';
    c.fillRect(x, y, bw, h);
    for (let i = 0; i < bw; i += 2) {
      c.fillStyle = `hsl(${Math.floor(i * 2.4 + t * 300) % 360},90%,58%)`;
      c.fillRect(x + i, y, 2, 2);
      c.fillRect(x + i, y + h - 2, 2, 2);
    }
    if (open < 1) return;
    F().draw(c, b.title, W / 2, y + 8, GRAD, { scale: 2, align: 'center', shadow: '#000', wave: (i) => Math.round(Math.sin(t * 9 + i * 0.7) * 1.5) });
    F().draw(c, b.line, W / 2, y + 27, '#ffffff', { align: 'center' });
  }

  // ================= 1. logo words: BIG / DING =================
  function toggle(key, name) {
    E.on[key] = !E.on[key];
    save();
    E.banner(E.on[key] ? 'CHEAT ON!' : 'CHEAT OFF', `${name} MODE ${E.on[key] ? 'ON' : 'OFF'}`);
    sCheat(E.on[key]);
    G.vibrate(E.on[key] ? [20, 40, 20, 40, 60] : [60]);
  }
  const WORDS = [
    { w: 'BIG', fn: () => toggle('big', 'BIG HEAD') },
    { w: 'DING', fn: () => toggle('ding', 'JINGLE BELL BALL') },
    { w: 'GURU', fn: () => G.setScene('guru') },
    { w: 'HOHO', fn: () => santaPeek() },
    { w: 'VEDOVN', fn: () => { E.fade = { t: 0, to: 'cabin' }; } },
  ];
  let buf = '', bufT = 0;
  function feed(ch) {
    const t = now();
    if (t - bufT > 3) buf = '';
    bufT = t;
    buf = (buf + ch).slice(-12);
    for (const w of WORDS) {
      if (buf.endsWith(w.w)) { buf = ''; w.fn(); return; }
    }
  }
  window.addEventListener('keydown', (e) => {
    if (G.sceneName !== 'menu' || e.repeat) return;
    const m = /^Key([A-Z])$/.exec(e.code);
    if (m) { const ch = m[1]; E.queue = () => feed(ch); }
  });

  // drawLogo() in scenes.js asks for a per-letter offset (hook), letters hop when tapped
  E.logoHop = function (i) {
    const s = E.hops[i];
    if (s == null) return 0;
    const p = (now() - s) / 0.32;
    if (p >= 1 || p < 0) { delete E.hops[i]; return 0; }
    return -Math.round(Math.sin(p * Math.PI) * 6);
  };
  function logoTap(tp) {
    const b = G.logoBox;
    if (!b || tp.y < b.y - 3 || tp.y > b.y + b.h + 5 || tp.x < b.x || tp.x >= b.x + b.w) return false;
    const i = Math.floor((tp.x - b.x) / b.adv);
    const ch = 'BOXING DAY'[i];
    if (!ch || ch === ' ') return false;
    E.hops[i] = now();
    G.audio.blip();
    feed(ch);
    return true;
  }

  // 1b. the jingle-bell ball (matchview.js drawBall hook) + a ding on every kick
  const BELL = ['..R.R..', '...o...', '..oYo..', '.oYHYo.', '.oYHYo.', 'oYYYYYo', 'OOOOOOO', '...k...'];
  const BELL_COL = { R: '#e0202a', o: '#a8680a', Y: '#ffd23a', H: '#fffbd0', O: '#b07810', k: '#2a1604' };
  let bellCv = null;
  function bellFrames() {
    if (bellCv) return bellCv;
    bellCv = [0, 1, -1].map((sw) => {
      const [cv, x] = G.makeCanvas(9, 8);
      BELL.forEach((row, r) => {
        const off = r < 4 ? sw : 0;
        for (let i = 0; i < row.length; i++) {
          if (row[i] === '.') continue;
          x.fillStyle = BELL_COL[row[i]];
          x.fillRect(i + 1 + off, r, 1, 1);
        }
      });
      return cv;
    });
    return bellCv;
  }
  E.drawBall = function (c, b, ox, oy) {
    if (!E.on.ding) return false;
    const bx = Math.round(b.x + ox), by = Math.round(b.y + oy), bz = Math.round(b.z);
    const cy = by - 1 - bz;
    const fr = Math.hypot(b.vx, b.vy) > 25 ? 1 + ((G.frame >> 3) & 1) : 0;
    c.drawImage(bellFrames()[fr], bx - 4, cy - 6);
    return true;
  };
  const kick0 = G.audio.kick, bounce0 = G.audio.bounce;
  G.audio.kick = function (power) {
    kick0.call(this, power);
    if (E.on.ding && G.sceneName === 'match') sBell(power == null ? 0.5 : power);
  };
  G.audio.bounce = function (speed) {
    bounce0.call(this, speed);
    if (E.on.ding && G.sceneName === 'match' && speed > 60) sBell(0.1);
  };

  // 1c. big heads: scale the head of every standing/running sprite 2x (players only, not Father Christmas)
  const bigCache = new WeakMap();
  let scratch = null;
  function makeBigHead(base) {
    const w = base.width, h = base.height, AX = G.sprites.AX, AY = G.sprites.AY;
    if (!scratch) {
      scratch = document.createElement('canvas');
      scratch.width = 32; scratch.height = 32;
      scratch.x = scratch.getContext('2d', { willReadFrequently: true });
    }
    scratch.x.clearRect(0, 0, 32, 32);
    scratch.x.drawImage(base, 0, 0);
    const d = scratch.x.getImageData(0, 0, w, h).data;
    const col = new Array(w * h).fill(null);
    for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] === 255) col[i] = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
    const head = [];
    let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
    for (let y = AY - 15; y <= AY - 11; y++) {
      for (let x = AX - 2; x <= AX + 2; x++) {
        const c = col[y * w + x];
        if (!c) continue;
        head.push([x, y, c]);
        col[y * w + x] = null;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
    if (!head.length) return base;
    const K = 2;
    const nx0 = Math.round((x0 + x1 + 1) / 2 - ((x1 - x0 + 1) * K) / 2);
    const ny0 = y1 + 1 - (y1 - y0 + 1) * K;
    for (const [x, y, c] of head) {
      for (let sy = 0; sy < K; sy++) {
        for (let sx = 0; sx < K; sx++) {
          const X = nx0 + (x - x0) * K + sx, Y = ny0 + (y - y0) * K + sy;
          if (X >= 0 && X < w && Y >= 0 && Y < h && !col[Y * w + X]) col[Y * w + X] = c;
        }
      }
    }
    const [cv, cx] = G.makeCanvas(w, h);
    const img = cx.createImageData(w, h);
    const D = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, c = col[i];
        if (c) { D[i * 4] = c[0]; D[i * 4 + 1] = c[1]; D[i * 4 + 2] = c[2]; D[i * 4 + 3] = 255; continue; }
        const n = (x > 0 && col[i - 1]) || (x < w - 1 && col[i + 1]) || (y > 0 && col[i - w]) || (y < h - 1 && col[i + w]);
        if (n) { D[i * 4] = 12; D[i * 4 + 1] = 14; D[i * 4 + 2] = 30; D[i * 4 + 3] = 200; }
      }
    }
    cx.putImageData(img, 0, 0);
    return cv;
  }
  const get0 = G.sprites.get;
  G.sprites.get = function (look, kind, view, frame) {
    const base = get0.call(G.sprites, look, kind, view, frame);
    if (!E.on.big || look.santa || (kind !== 'run' && kind !== 'celebrate')) return base;
    let b = bigCache.get(base);
    if (!b) { b = makeBigHead(base); bigCache.set(base, b); }
    return b;
  };

  // ================= 2. Guru Meditation =================
  const CAUSES = [
    'TOO MUCH CHRISTMAS PUDDING IN CHIP RAM', 'FATHER CHRISTMAS SAT ON THE JOYSTICK', 'SNOW IN DF0:',
    'THE WOOD STOVE ATE DISK 2', 'MØRKETID BUFFER OVERFLOW', 'A REINDEER CHEWED THE COPPER LIST',
  ];
  S.guru = {
    enter() {
      this.t = 0; this.out = 0;
      this.cause = G.pick(CAUSES);
      G.audio.stopSong();
      G.vibrate([140]);
    },
    update(dt) {
      this.t += dt;
      if (this.out) {
        this.out += dt;
        if (this.out > 0.6) { G.setScene('menu'); E.banner('ONLY JOKING!', KAL.t('NO FLOPPIES WERE HARMED - GOD JUL!', 'NO FLOPPIES WERE HARMED - MERRY CHRISTMAS!')); }
        return;
      }
      if (this.t > 0.6 && (I().anyPressed || I().menu.back)) { this.out = 0.001; G.audio.select(); }
    },
    render(c) {
      const W = G.W, H = G.H, t = this.t;
      if (this.out) {
        for (let y = 0; y < H; y += 1 + Math.floor(Math.random() * 3)) {
          c.fillStyle = `hsl(${Math.floor(Math.random() * 360)},90%,${30 + Math.random() * 40}%)`;
          c.fillRect(0, y, W, 3);
        }
        return;
      }
      c.fillStyle = '#000';
      c.fillRect(0, 0, W, H);
      const RED = '#ff2a1a';
      const touch = I().lastDevice === 'touch';
      const l1 = touch ? 'SOFTWARE FAILURE.   TAP TO CONTINUE.'
        : W >= 350 ? 'SOFTWARE FAILURE.   PRESS LEFT MOUSE BUTTON TO CONTINUE.' : 'SOFTWARE FAILURE.  CLICK TO CONTINUE.';
      const l2 = 'GURU MEDITATION #00000026.00001991';
      const bw = Math.min(W - 6, Math.max(F().width(l1), F().width(l2)) + 30), bh = 38;
      const x = Math.round(W / 2 - bw / 2), y = G.safe.t + 6;
      if (Math.floor(t / 0.75) % 2 === 0) {
        c.fillStyle = RED;
        c.fillRect(x, y, bw, 4); c.fillRect(x, y + bh - 4, bw, 4);
        c.fillRect(x, y, 4, bh); c.fillRect(x + bw - 4, y, 4, bh);
      }
      F().draw(c, l1, W / 2, y + 9, RED, { align: 'center' });
      F().draw(c, l2, W / 2, y + 22, RED, { align: 'center' });
      if (t > 1.4) {
        F().draw(c, 'CAUSE:', W / 2, y + bh + 22, '#6a6a6a', { align: 'center' });
        F().draw(c, this.cause, W / 2, y + bh + 33, '#9a9a9a', { align: 'center' });
      }
      if (t > 3 && Math.floor(t * 2) % 2) F().draw(c, '_', 6 + G.safe.l, H - G.safe.b - 12, '#9a9a9a');
    },
  };
  function versionTap(tp) {
    const W = G.W;
    const r = { x: W - G.safe.r - 46, y: 0, w: 46 + G.safe.r, h: 16 };
    if (!inRect(tp, r)) return false;
    const t = now();
    E.vTaps = E.vTaps.filter((v) => t - v < 2.5);
    E.vTaps.push(t);
    E.vFlash = 0.12;
    if (E.vTaps.length >= 5) { E.vTaps = []; G.setScene('guru'); }
    return true;
  }

  // ================= 3. Father Christmas behind the tree =================
  const SANTA_LOOK = {
    kit: { shirt: '#c8102e', shirt2: '#ffffff', pattern: 'trim', shorts: '#c8102e', socks: '#151515' },
    skin: G.SKINS[1], hair: G.HAIRS[6], keeper: false, santa: true,
  };
  const LINES = ['HO HO HO!', KAL.t('GOD JUL!', 'MERRY CHRISTMAS!'), 'HO HO HO!', 'PSST! HOLD THE TREE...'];
  let lineI = 0;
  function treeRect() {
    const tb = S.menu.treeBox;
    if (!tb) return null;
    return { x: tb.x + 4 * tb.s, y: tb.y + 4 * tb.s, w: 40 * tb.s, h: 46 * tb.s };
  }
  function santaPeek() {
    const tb = S.menu.treeBox;
    const st = E.santa;
    if (st && st.t < 0.25 + st.stay) { st.t = Math.max(st.t, 0.25); st.stay = st.t - 0.25 + 1.8; st.jumpT = st.t; }
    else E.santa = { t: 0, stay: 1.8, jumpT: 0.25 };
    E.santa.line = LINES[lineI++ % LINES.length];
    sHoHoHo();
    setTimeout(sSleigh, 650);
    G.vibrate(25);
    if (tb) {
      for (let i = 0; i < 14; i++) {
        E.parts.push({ x: tb.x + (10 + Math.random() * 26) * tb.s, y: tb.y + (8 + Math.random() * 34) * tb.s, vx: G.rand(-8, 8), vy: G.rand(-6, 6), life: G.rand(0.6, 1.3), s: tb.s });
      }
    }
  }
  function santaK() {
    const st = E.santa;
    if (!st) return 0;
    const ease = (p) => 1 - (1 - p) * (1 - p);
    if (st.t < 0.25) return ease(st.t / 0.25);
    if (st.t < 0.25 + st.stay) return 1;
    return Math.max(0, 1 - ease((st.t - 0.25 - st.stay) / 0.25));
  }
  function bubble(c, txt, ax, ay) {
    const W = G.W;
    const w = F().width(txt) + 8, h = 11;
    const x = Math.round(G.clamp(ax - w + 10, 2 + G.safe.l, W - G.safe.r - w - 2));
    const y = Math.round(Math.max(2, ay - h - 6));
    c.fillStyle = '#1a1c2c';
    c.fillRect(x - 1, y - 1, w + 2, h + 2);
    const tx = Math.round(G.clamp(ax - 4, x + 2, x + w - 6));
    c.fillRect(tx - 1, y + h, 5, 2); c.fillRect(tx, y + h + 2, 3, 2); c.fillRect(tx + 1, y + h + 4, 2, 1);
    c.fillStyle = '#ffffff';
    c.fillRect(x, y, w, h);
    c.fillRect(tx, y + h, 3, 2); c.fillRect(tx + 1, y + h + 2, 1, 2);
    F().draw(c, txt, x + 4, y + 2, '#c8102e');
  }
  function drawSanta(c) {
    const tb = S.menu.treeBox;
    const k = santaK();
    if (!tb || !S.menu.treeCv || k <= 0) return;
    const s = tb.s, st = E.santa;
    const jt = st.t - st.jumpT;
    const jump = jt > 0 && jt < 0.3 ? Math.round(Math.sin((jt / 0.3) * Math.PI) * 3 * s) : 0;
    const ax = tb.x + (22 - 15 * k) * s, ay = tb.y + 48 * s - jump;
    const wave = k >= 1 && Math.floor(st.t / 0.28) % 2 === 0;
    const spr = G.sprites.get(SANTA_LOOK, wave ? 'celebrate' : 'run', 'd', 0);
    c.drawImage(spr, Math.round(ax - G.sprites.AX * s), Math.round(ay - G.sprites.AY * s), spr.width * s, spr.height * s);
    c.drawImage(S.menu.treeCv, tb.x, tb.y, 48 * s, 50 * s); // the tree goes back in front of him
    if (k > 0.85) bubble(c, st.line, ax - 2 * s, ay - 17 * s);
  }

  // ================= 4. the cabin (Julelandsby) =================
  const NN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const nm = (m) => NN[m % 12] + (Math.floor(m / 12) - 1);
  // "Stille natt" / Silent Night (Franz Xaver Gruber, 1818 - public domain), 6/8, one eighth = 2 steps
  const SN_LEAD = [
    'G4:3 A4:1 G4:2 E4:6', 'G4:3 A4:1 G4:2 E4:6', 'D5:4 D5:2 B4:6', 'C5:4 C5:2 G4:6',
    'A4:4 A4:2 C5:3 B4:1 A4:2', 'G4:3 A4:1 G4:2 E4:6', 'A4:4 A4:2 C5:3 B4:1 A4:2', 'G4:3 A4:1 G4:2 E4:6',
    'D5:4 D5:2 F5:3 D5:1 B4:2', 'C5:6 E5:6', 'C5:3 G4:1 E4:2 G4:3 F4:1 D4:2', 'C4:12',
  ];
  const SN_CH = [['C'], ['C'], ['G7'], ['C'], ['F'], ['C'], ['F'], ['C'], ['G7'], ['C'], ['C', 'G7'], ['C']];
  const ROOT = { C: 48, F: 53, G7: 55 };
  const ARP = { C: [0, 7, 12, 16, 12, 7], F: [0, 7, 12, 16, 12, 7], G7: [0, 7, 10, 16, 12, 7] };
  let silentNight = null;
  function song() {
    if (silentNight) return silentNight;
    const arp = [], bass = [];
    for (const chs of SN_CH) {
      if (chs.length === 1) {
        arp.push(ARP[chs[0]].map((iv) => nm(ROOT[chs[0]] + iv) + ':2').join(' '));
        bass.push(nm(ROOT[chs[0]] - 12) + ':12');
      } else {
        for (const ch of chs) {
          arp.push(ARP[ch].slice(0, 3).map((iv) => nm(ROOT[ch] + iv) + ':2').join(' '));
          bass.push(nm(ROOT[ch] - 12) + ':6');
        }
      }
    }
    silentNight = G.music.compile({
      name: 'silent', bpm: 84, bars: 12, barSteps: 12,
      channels: [
        { name: 'lead', wave: 'triangle', vol: 0.2, sustain: 0.55, decay: 0.35, echo: true, vib: true, transpose: 12, seq: SN_LEAD.join(' ') },
        { name: 'box', wave: 'p12', vol: 0.025, sustain: 0.2, decay: 0.08, transpose: 24, seq: SN_LEAD.join(' ') },
        { name: 'harp', wave: 'triangle', vol: 0.07, sustain: 0.35, decay: 0.2, echo: true, seq: arp.join(' ') },
        { name: 'bass', wave: 'triangle', vol: 0.2, sustain: 0.7, decay: 0.4, seq: bass.join(' ') },
      ],
    });
    return silentNight;
  }
  E.song = song;

  const NAME = F().fold(KAL.NAME); // the player's name from the calendar, in letters the pixel font has
  const CABIN_TXT = KAL.t(
    'DU FANT HYTTA!          VEDOVNEN KNITRER, NORDLYSET DANSER OG SNØEN DALER STILLE ...  KAMPEN KAN VENTE LITT.          ' +
    'TRYKK PÅ HYTTA FOR Å LEGGE I OVNEN - ELLER PÅ HIMMELEN FOR ET STJERNESKUDD.          ' +
    'GOD JUL TIL DEG OG DINE' + (NAME ? ', ' + NAME : '') + '!          HILSEN CLAUDE          *          ',
    'YOU FOUND THE CABIN!          THE WOOD STOVE CRACKLES, THE NORTHERN LIGHTS DANCE AND THE SNOW FALLS SOFTLY ...  THE MATCH CAN WAIT A LITTLE.          ' +
    'TAP THE CABIN TO PUT ANOTHER LOG IN THE STOVE - OR TAP THE SKY FOR A SHOOTING STAR.          ' +
    'MERRY CHRISTMAS TO YOU AND YOURS' + (NAME ? ', ' + NAME : '') + '!          BEST WISHES, CLAUDE          *          ');

  let cabinCv = null;
  function cabinArt() {
    if (cabinCv) return cabinCv;
    const [cv, x] = G.makeCanvas(96, 72);
    const R = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
    const rnd = G.seeded(1991);
    const logRow = (x0, x1, y) => {
      if (x1 <= x0) return;
      R(x0, y, x1 - x0, 2, '#6b3a1c');
      R(x0, y, x1 - x0, 1, '#7a4624');
      R(x0, y + 2, x1 - x0, 1, '#3a1c0a');
      for (let k = 0; k < Math.ceil((x1 - x0) / 16); k++) R(x0 + Math.floor(rnd() * (x1 - x0 - 1)), y + 1, 2, 1, '#5a2f16');
    };
    // chimney (rises behind the right roof slope)
    R(64, 12, 8, 20, '#454552');
    for (let i = 0; i < 12; i++) R(64 + Math.floor(rnd() * 7), 13 + Math.floor(rnd() * 16), 2, 1, '#5c5c6c');
    R(63, 10, 10, 3, '#5a5a6a');
    R(63, 9, 10, 1, '#eef4ff'); R(64, 8, 8, 1, '#eef4ff');
    // gable wall (logs) with a small glowing attic window
    for (let y = 13; y < 44; y++) { const hw = Math.round(((y - 12) / 34) * 43) - 4; if (hw > 0) R(48 - hw, y, hw * 2, 1, '#3a1c0a'); }
    for (let y = 21; y < 44; y += 3) {
      const hw = Math.round(((y - 17) / 27) * 32);
      logRow(48 - hw, 48 + hw, y);
    }
    R(46, 30, 5, 5, '#2a160a');
    // log walls with log ends at the corners
    for (let y = 44; y < 68; y += 3) {
      logRow(16, 80, y);
      R(12, y, 4, 2, '#8a5a30'); R(80, y, 4, 2, '#8a5a30');
      R(13, y, 1, 1, '#b8844e'); R(82, y, 1, 1, '#b8844e');
    }
    R(16, 68, 64, 2, '#6b3a1c');
    // roof edges: dark boards with a thick layer of snow on top
    for (let y = 12; y <= 46; y++) {
      const d = Math.round(((y - 12) / 34) * 43);
      const xl = 48 - d, xr = 48 + d;
      R(xl + 3, y, 3, 1, '#2a160a'); R(xr - 5, y, 3, 1, '#2a160a');
      R(xl - 1, y, 5, 1, '#e8eef8'); R(xr - 3, y, 5, 1, '#c8d4ea');
      if (rnd() < 0.3) R(xl - 2, y, 1, 1, '#dbe4f4');
      if (rnd() < 0.3) R(xr + 2, y, 1, 1, '#c8d4ea');
    }
    R(45, 10, 7, 2, '#e8eef8'); R(46, 9, 5, 1, '#e8eef8');
    // icicles under the eaves
    for (const [x0, x1] of [[5, 16], [80, 91]]) for (let xx = x0; xx < x1; xx += 2 + Math.floor(rnd() * 2)) R(xx, 47, 1, 1 + Math.floor(rnd() * 3), '#bfe4ff');
    // window frame + door (the glass is drawn live, it flickers)
    R(21, 49, 19, 15, '#2a160a');
    R(54, 50, 13, 20, '#2a160a');
    R(55, 51, 11, 19, '#5a2f16');
    R(58, 51, 1, 19, '#43220e'); R(62, 51, 1, 19, '#43220e');
    R(64, 61, 1, 1, '#e0b050');
    // wreath with a red bow
    for (const [dx, dy] of [[-1, -2], [0, -2], [1, -2], [-2, -1], [2, -1], [-2, 0], [2, 0], [-2, 1], [2, 1], [-1, 2], [1, 2]]) R(60 + dx, 55 + dy, 1, 1, dx === 0 || dy === 0 ? '#2f8f40' : '#1f6b2e');
    R(59, 57, 1, 1, '#e0202a'); R(61, 57, 1, 1, '#e0202a'); R(60, 57, 1, 2, '#ff4040');
    R(56, 54, 1, 1, '#ffd23a');
    // snow piled against the walls
    for (let xx = 10; xx < 86; xx++) {
      if (xx > 53 && xx < 68) continue;
      const hh = Math.max(1, Math.round(2.5 + Math.sin(xx * 0.4) + rnd() * 1.5));
      R(xx, 71 - hh, 1, hh, '#dfe8f5');
    }
    R(53, 70, 15, 2, '#c8d3e8');
    cabinCv = cv;
    return cv;
  }

  function drawPine(c, x, by, hgt, s) {
    const R = (a, b, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x + a * s), Math.round(by + b * s), w * s, h * s); };
    R(-1, -3, 2, 3, '#2a1608');
    const tiers = [[-hgt, 0.42, 0.32], [-hgt * 0.68, 0.4, 0.48], [-hgt * 0.38, 0.38, 0.62]];
    for (const [top, rf, wf] of tiers) {
      const rows = Math.max(3, Math.round(hgt * rf));
      const wb = Math.max(3, Math.round(hgt * wf)) | 1;
      for (let i = 0; i < rows; i++) {
        const w = Math.max(1, Math.round(1 + ((wb - 1) * i) / (rows - 1))) | 1;
        const xl = -Math.floor(w / 2);
        R(xl, Math.round(top + i), w, 1, '#0d3020');
        R(xl, Math.round(top + i), Math.ceil(w / 2), 1, '#144430');
        if (i === rows - 1 || i < 2) R(xl, Math.round(top + i), Math.max(1, Math.ceil(w / 3)), 1, '#dbe4f4');
      }
    }
  }

  S.cabin = {
    enter() {
      this.t = 0; this.flare = 0; this.scroll = 0; this.crackT = 0.3; this.smokeT = 0;
      this.smoke = []; this.sparks = []; this.shoot = []; this.flakes = []; this.stars = null;
      G.audio.playSong(song());
    },
    addWood() {
      this.flare = Math.min(1.6, this.flare + 1);
      for (let i = 0; i < 26; i++) this.sparks.push({ x: 68, y: 8, vx: G.rand(-14, 14), vy: G.rand(-70, -30), life: G.rand(0.5, 1.2) });
      for (let i = 0; i < 6; i++) setTimeout(() => sCrackle(0.12 + Math.random() * 0.1), i * 70 + Math.random() * 40);
      G.vibrate(15);
    },
    update(dt) {
      this.t += dt;
      this.scroll += dt * 36;
      this.flare = Math.max(0, this.flare - dt * 0.3);
      const inp = I();
      if (this.t > 0.3) {
        if (inp.menu.back || tapIn(this.backRect)) { G.audio.back(); G.setScene('menu'); return; }
        if (inp.menu.ok) this.addWood();
        for (const tp of inp.taps) {
          if (inRect(tp, this.cabinRect)) this.addWood();
          else if (tp.y < this.groundY - 8) {
            this.shoot.push({ x: tp.x, y: tp.y, vx: -G.rand(110, 160), vy: G.rand(40, 70), life: 0.8 });
            snd((A, t) => A._tone(t, 'sine', 2400, 900, 0.4, 0.03));
          }
        }
      }
      this.crackT -= dt;
      if (this.crackT <= 0) {
        sCrackle(0.035 + Math.min(1, this.flare) * 0.07);
        this.crackT = this.flare > 0.3 ? G.rand(0.04, 0.2) : G.rand(0.12, 0.75);
      }
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = this.flare > 0.3 ? 0.07 : 0.16;
        this.smoke.push({ x: 68 + G.rand(-1, 1), y: 7, vx: G.rand(2, 5), vy: G.rand(-9, -6), r: 1.5, life: 0, max: G.rand(3.5, 5.5) });
      }
      for (const p of this.smoke) { p.life += dt; p.x += (p.vx + p.life * 2.5) * dt; p.y += p.vy * dt; p.r += dt * 1.3; }
      this.smoke = this.smoke.filter((p) => p.life < p.max);
      if (this.flare > 0.5 && Math.random() < 0.3) this.sparks.push({ x: 68, y: 8, vx: G.rand(-8, 8), vy: G.rand(-50, -25), life: G.rand(0.4, 0.9) });
      for (const p of this.sparks) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 25 * dt; }
      this.sparks = this.sparks.filter((p) => p.life > 0);
      for (const p of this.shoot) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      this.shoot = this.shoot.filter((p) => p.life > 0);
    },
    render(c) {
      const W = G.W, H = G.H, t = this.t;
      const s = H >= 200 ? 2 : 1;
      const groundY = (this.groundY = Math.round(H * 0.74));
      // night sky
      for (let y = 0; y < groundY; y += 2) {
        const k = y / groundY;
        c.fillStyle = `rgb(${Math.round(2 + k * 12)},${Math.round(3 + k * 20)},${Math.round(16 + k * 46)})`;
        c.fillRect(0, y, W, 2);
      }
      // stars
      if (!this.stars || this.starsFor !== W + 'x' + H) {
        const r = G.seeded(26121991);
        this.stars = [];
        for (let i = 0; i < Math.round((W * H) / 900); i++) this.stars.push({ x: Math.floor(r() * W), y: Math.floor(r() * groundY * 0.85), p: r() * 6, b: r() });
        this.starsFor = W + 'x' + H;
      }
      for (const st of this.stars) {
        const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * (1 + st.b * 2) + st.p));
        c.fillStyle = `rgba(255,255,240,${a})`;
        c.fillRect(st.x, st.y, 1, 1);
      }
      // the northern lights
      for (const [yb, amp, sp] of [[0.1, 1, 1], [0.2, 0.55, -0.7]]) {
        for (let x = 0; x < W; x += 2) {
          const y0 = H * yb + Math.sin(x * 0.011 + t * 0.21 * sp) * 10 + Math.sin(x * 0.029 - t * 0.37) * 5;
          const L = 26 + Math.sin(x * 0.043 + t * 0.6 * sp) * 10 + Math.sin(x * 0.013 - t * 0.3) * 6;
          const a = (0.5 + 0.5 * Math.sin(x * 0.021 + t * 0.8 * sp)) * amp;
          for (let k = 0; k < 6; k++) {
            const al = (0.035 + 0.11 * (k / 5)) * (0.4 + a * 0.9);
            c.fillStyle = k < 2 ? `rgba(170,90,255,${al})` : `rgba(60,255,150,${al})`;
            c.fillRect(x, Math.round(y0 + (k / 6) * L), 2, Math.ceil(L / 6) + 1);
          }
          c.fillStyle = `rgba(170,255,210,${0.34 * (0.3 + a * 0.7)})`;
          c.fillRect(x, Math.round(y0 + L), 2, 1);
        }
      }
      // moon
      const mx = Math.round(W * 0.86), my = Math.round(H * 0.15);
      c.drawImage(G.pixelDisc(5 * s, '#f4efcf', '#d8d2b0'), mx - 5 * s, my - 5 * s);
      c.fillStyle = '#dcd6b4';
      c.fillRect(mx - 2 * s, my - s, 2 * s, 2 * s); c.fillRect(mx + s, my + 2 * s, s, s); c.fillRect(mx + s, my - 3 * s, s, s);
      // mountains (two ridges)
      for (const [base, amp, f, ph, col] of [[0.5, 16, 0.017, 0, '#16204a'], [0.6, 11, 0.026, 2, '#0f1838']]) {
        c.fillStyle = col;
        for (let x = 0; x < W; x += 2) {
          const yy = Math.round(H * base + Math.sin(x * f + ph) * amp + Math.sin(x * f * 2.7 + ph) * amp * 0.35);
          c.fillRect(x, yy, 2, groundY - yy + 12);
        }
      }
      // layout: cabin in the middle, pines around it
      const cv = cabinArt();
      const cabX = Math.round(W / 2 - 48 * s), cabY = groundY + 3 * s - 70 * s;
      this.cabinRect = { x: cabX + 6 * s, y: cabY + 12 * s, w: 84 * s, h: 60 * s };
      // snow on the ground
      for (let x = 0; x < W; x += 2) {
        const yy = Math.round(groundY + Math.sin(x * 0.02) * 2 + Math.sin(x * 0.007 + 1) * 3);
        c.fillStyle = '#c6d1e8';
        c.fillRect(x, yy, 2, H - yy);
        c.fillStyle = '#e4ebf7';
        c.fillRect(x, yy, 2, 1);
      }
      // pines spread over the free space left and right of the cabin
      const leftEnd = cabX + 4 * s, rightStart = cabX + 92 * s;
      for (const [fx, h] of [[0.12, 24], [0.42, 32], [0.76, 22]]) drawPine(c, leftEnd * fx, groundY + s, h, s);
      for (const [fx, h] of [[0.22, 26], [0.55, 34], [0.88, 21]]) drawPine(c, rightStart + (W - rightStart) * fx, groundY + s, h, s);
      // fire intensity: flicker + extra wood
      const f = G.clamp(0.72 + 0.14 * Math.sin(t * 13) * Math.sin(t * 7.3) + 0.08 * Math.sin(t * 29) + this.flare * 0.35, 0.4, 1.6);
      // warm glow + light on the snow
      const wx = cabX + 30 * s, wy = cabY + 56 * s;
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(wx, wy, 2, wx, wy, 34 * s * Math.min(1.3, f));
      g.addColorStop(0, `rgba(255,170,70,${0.45 * Math.min(1, f)})`);
      g.addColorStop(1, 'rgba(255,170,70,0)');
      c.fillStyle = g;
      c.fillRect(wx - 50 * s, wy - 50 * s, 100 * s, 100 * s);
      c.globalCompositeOperation = 'source-over';
      c.drawImage(cv, cabX, cabY, 96 * s, 72 * s);
      c.fillStyle = `rgba(255,180,80,${0.24 * Math.min(1.2, f)})`;
      c.beginPath();
      c.moveTo(cabX + 21 * s, groundY + 3 * s);
      c.lineTo(cabX + 40 * s, groundY + 3 * s);
      c.lineTo(cabX + 52 * s, groundY + 22 * s);
      c.lineTo(cabX + 8 * s, groundY + 22 * s);
      c.closePath();
      c.fill();
      // the window: glass, a tiny tree and the wood stove
      const P = (a, b, w, h, col) => { c.fillStyle = col; c.fillRect(cabX + a * s, cabY + b * s, w * s, h * s); };
      const lerpc = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * G.clamp(k, 0, 1))).join(',')})`;
      const glass = lerpc([235, 130, 45], [255, 236, 160], (f - 0.5) / 0.6);
      P(22, 50, 17, 13, glass);
      P(22, 50, 17, 2, lerpc([255, 170, 70], [255, 248, 200], (f - 0.5) / 0.6));
      P(47, 31, 3, 3, glass);
      P(25, 58, 3, 1, '#1f6b2e'); P(24, 59, 5, 1, '#1f6b2e'); P(23, 60, 7, 2, '#1a5a26'); P(26, 62, 1, 1, '#3a2010'); P(26, 57, 1, 1, '#ffd23a');
      P(33, 52, 2, 5, '#141414');
      P(32, 57, 6, 6, '#181818');
      P(33, 59, 4, 2, Math.sin(t * 17) > 0 ? '#ff8a1a' : '#ffd23a');
      if (this.flare > 0.2) P(34, 59, 2, 1, '#fff6b0');
      P(30, 50, 1, 13, '#2a160a'); P(22, 56, 17, 1, '#2a160a');
      // a string of Christmas lights under the eaves
      const LC = ['#ff4040', '#ffd23a', '#40c8ff', '#40ff70', '#ff70ff'];
      for (let i = 0, lx = 19; lx < 79; lx += 4, i++) P(lx, 45 + (i % 2), 1, 1, (Math.floor(t * 2.5) + i) % 4 ? LC[i % LC.length] : '#3a1c0a');
      // smoke and sparks from the chimney
      for (const p of this.smoke) {
        const a = 0.32 * (1 - p.life / p.max) * Math.min(1, p.life * 3);
        c.fillStyle = `rgba(150,158,182,${a})`;
        const r = Math.round(p.r * s);
        c.fillRect(Math.round(cabX + p.x * s - r), Math.round(cabY + p.y * s - r), r * 2, r * 2);
      }
      for (const p of this.sparks) {
        c.fillStyle = p.life > 0.4 ? '#ffd23a' : '#ff7a1a';
        c.fillRect(Math.round(cabX + p.x * s), Math.round(cabY + p.y * s), s, s);
      }
      // village sign in the snow
      const sx = Math.round(Math.max(G.safe.l + 6, cabX - 70)), sy = groundY + 8 * s;
      const sw = F().width('JULELANDSBY') + 8;
      c.fillStyle = '#3a2010';
      c.fillRect(sx + 4, sy + 9, 2 * s, 9 * s); c.fillRect(sx + sw - 4 - 2 * s, sy + 9, 2 * s, 9 * s);
      c.fillStyle = '#2a160a'; c.fillRect(sx - 1, sy - 1, sw + 2, 13);
      c.fillStyle = '#7a4a24'; c.fillRect(sx, sy, sw, 11);
      c.fillStyle = '#eef4ff'; c.fillRect(sx - 1, sy - 2, sw + 2, 2);
      F().draw(c, 'JULELANDSBY', sx + 4, sy + 2, '#ffe2a8');
      // shooting stars
      for (const p of this.shoot) {
        for (let k = 0; k < 8; k++) {
          c.fillStyle = `rgba(255,255,230,${Math.min(1, p.life * 2) * (1 - k / 8)})`;
          c.fillRect(Math.round(p.x - p.vx * k * 0.012), Math.round(p.y - p.vy * k * 0.012), 1, 1);
        }
      }
      // gentle snowfall
      const n = Math.round((W * H) / 700);
      while (this.flakes.length < n) this.flakes.push({ x: Math.random() * W, y: Math.random() * H, z: 0.4 + Math.random() * 1.2, p: Math.random() * 6 });
      c.fillStyle = 'rgba(255,255,255,0.85)';
      for (const fl of this.flakes) {
        fl.y += fl.z * 0.25; fl.x += Math.sin(t * 1.1 + fl.p) * 0.12;
        if (fl.y > H) { fl.y = -2; fl.x = Math.random() * W; }
        const z = fl.z > 1.3 ? 2 : 1;
        c.fillRect(Math.round(fl.x), Math.round(fl.y), z, z);
      }
      // scroller
      const yS = H - G.safe.b - 12;
      c.fillStyle = 'rgba(8,12,36,0.8)';
      c.fillRect(0, yS - 3, W, 12);
      const total = CABIN_TXT.length * 6;
      if (this.scroll > total + W) this.scroll = 0;
      const i0 = Math.max(0, Math.floor((this.scroll - W) / 6) - 1), i1 = Math.min(CABIN_TXT.length, Math.ceil(this.scroll / 6) + 1);
      F().draw(c, CABIN_TXT.slice(i0, i1), Math.round(W - this.scroll + i0 * 6), yS, '#ffd9a0');
      this.backRect = G.uiButton(c, 'BACK', G.safe.l + 6, G.safe.t + 5, 40);
      if (t < 0.8) { c.fillStyle = `rgba(0,0,0,${1 - t / 0.8})`; c.fillRect(0, 0, W, H); }
    },
  };

  // ================= 5. ROLSETH's hat-trick earns him a nisselue =================
  function hatTrick(M) {
    if (!M || M.demo || M.eggHat === 2) return;
    const t0 = M.teams[0];
    if (t0.human !== 0) return;
    const p = t0.players.find((q) => q.name === 'ROLSETH');
    if (!p) return;
    if (!M.eggHat && p.stat.g >= 3) {
      M.eggHat = 1;
      p.look.santa = true;
      p.look._key = null;
      M.say('HAT-TRICK!', 3.2, '#ffd23a', true);
      G.audio.playSong(G.music.fanfare);
      G.vibrate([60, 60, 60, 60, 60, 60, 200]);
    } else if (M.eggHat === 1 && M.state === 'restart') M.eggHatKO = true;
    else if (M.eggHat === 1 && M.eggHatKO && M.state === 'play') {
      // after the kick-off, so the line doesn't cover him standing at the centre circle
      M.eggHat = 2;
      M.say(KAL.t('ROLSETH EARNS HIS NISSELUE!', 'ROLSETH EARNS HIS SANTA HAT!'), 3.6, '#ffd23a');
    }
  }

  // ================= hooks into the scenes =================
  const HINTS = [
    'TIP: THE LOGO KNOWS A FEW BIG WORDS', 'TIP: SOME WORDS ON THE LOGO GO DING', 'TIP: SANTA IS SHY - LOOK BEHIND THE TREE',
    'TIP: NEVER POKE THE VERSION NUMBER', 'TIP: A HAT-TRICK EARNS YOU A HAT', 'TIP: COLD? HOLD THE TREE A LITTLE',
  ];
  const pre0 = S.prematch.enter;
  S.prematch.enter = function (p) {
    pre0.call(this, p);
    if (Math.random() < 0.3) this.tip = G.pick(HINTS);
  };

  const mu0 = S.match.update;
  S.match.update = function (dt) {
    mu0.call(this, dt);
    if (G.scene === this) hatTrick(this.M);
  };

  // cheat indicator (top-left of the menu) - tap it to switch every cheat off again
  function cheatRect() {
    if (!E.on.big && !E.on.ding) return null;
    return { x: 0, y: 0, w: G.safe.l + F().width(cheatText()) + 10, h: 13 };
  }
  const cheatText = () => [E.on.big && 'BIG HEADS', E.on.ding && 'DING BALL'].filter(Boolean).join(' + ');

  const menuEnter0 = S.menu.enter;
  S.menu.enter = function (p) {
    menuEnter0.call(this, p);
    E.santa = null; E.parts = []; E.fade = null; E.vTaps = []; E.hops = {};
  };
  const menuUpdate0 = S.menu.update;
  S.menu.update = function (dt) {
    // tick the eggs
    if (E.ban) { E.ban.t += dt; if (E.ban.t >= E.ban.max) E.ban = null; }
    if (E.santa) { E.santa.t += dt; if (E.santa.t > 0.5 + E.santa.stay) E.santa = null; }
    E.vFlash = Math.max(0, E.vFlash - dt);
    for (const p of E.parts) { p.life -= dt; p.vy += 70 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    E.parts = E.parts.filter((p) => p.life > 0);
    if (E.fade) {
      E.fade.t += dt;
      if (E.fade.t >= 0.5) { const to = E.fade.to; E.fade = null; G.setScene(to); }
      return; // input is ignored for half a second while fading out
    }
    if (E.queue) { const fn = E.queue; E.queue = null; fn(); if (G.scene !== this || E.fade) return; }
    // taps on the eggs are consumed so they don't also pick a menu item (the menu rows are full width)
    const inp = I();
    if (inp.taps.length) {
      const keep = [];
      for (const tp of inp.taps) {
        const cr = cheatRect();
        if (cr && inRect(tp, cr)) {
          E.on.big = E.on.ding = false; save();
          E.banner('CHEATS OFF', 'BACK TO NORMAL FOOTBALL'); sCheat(false);
        } else if (versionTap(tp)) {
          if (G.scene !== this) return;
        } else if (inRect(tp, treeRect())) santaPeek();
        else if (!logoTap(tp)) keep.push(tp);
      }
      if (keep.length !== inp.taps.length) inp.taps = keep;
    }
    // hold a finger on the tree -> the cabin
    const tr = treeRect();
    if (tr) {
      const tn = now();
      for (const q of presses.values()) {
        if (q.fired || !inRect({ x: q.x0, y: q.y0 }, tr) || Math.hypot(q.x - q.x0, q.y - q.y0) > 12) continue;
        const held = tn - q.t0;
        if (held > 0.6 && E.santa && !q.said) { q.said = true; E.santa.line = 'COME IN FROM THE COLD...'; E.santa.stay = E.santa.t + 2; }
        if (held > 1.4) { q.fired = true; E.fade = { t: 0, to: 'cabin' }; sSleigh(); return; }
      }
    }
    menuUpdate0.call(this, dt);
  };
  const menuRender0 = S.menu.render;
  S.menu.render = function (c) {
    menuRender0.call(this, c);
    drawSanta(c);
    if (E.parts.length) {
      c.fillStyle = '#ffffff';
      for (const p of E.parts) c.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    if (E.vFlash > 0) F().draw(c, 'V' + G.VERSION, G.W - G.safe.r - 4, 4, '#ffffff', { align: 'right' });
    if (E.on.big || E.on.ding) F().draw(c, cheatText(), G.safe.l + 4, 4, Math.floor(now() * 2) % 4 ? '#c8a040' : '#ffd23a');
    drawBanner(c);
    if (E.fade) { c.fillStyle = `rgba(0,0,0,${Math.min(1, E.fade.t / 0.5)})`; c.fillRect(0, 0, G.W, G.H); }
  };

  // our own pointer bookkeeping (for the long-press); input.js keeps doing all the real work
  const presses = new Map();
  const cvEl = document.getElementById('screen');
  function toGame(e) {
    const r = cvEl.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * G.W, y: ((e.clientY - r.top) / r.height) * G.H };
  }
  if (cvEl) {
    cvEl.addEventListener('pointerdown', (e) => {
      const p = toGame(e);
      presses.set(e.pointerId, { x: p.x, y: p.y, x0: p.x, y0: p.y, t0: now() });
    });
    cvEl.addEventListener('pointermove', (e) => {
      const q = presses.get(e.pointerId);
      if (!q) return;
      const p = toGame(e);
      q.x = p.x; q.y = p.y;
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cvEl.addEventListener(ev, (e) => presses.delete(e.pointerId));
    window.addEventListener('blur', () => presses.clear());
  }
})();
