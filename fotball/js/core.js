'use strict';
/* Core: namespace, utilities, screen scaling, scene manager, main loop */
(function () {
  const G = (window.G = window.G || {});
  G.VERSION = '0.11.3';

  // ---------- utils ----------
  G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  G.lerp = (a, b, t) => a + (b - a) * t;
  G.rand = (a = 0, b = 1) => a + Math.random() * (b - a);
  G.randi = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  G.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  G.chance = (p) => Math.random() < p;
  G.angDiff = (a, b) => {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  G.seeded = function (seed) {
    let s = seed >>> 0 || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  };
  G.hash = function (str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
  };
  G.hexToRgb = function (hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  G.colorDist = function (a, b) {
    const x = G.hexToRgb(a), y = G.hexToRgb(b);
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  };
  G.shade = function (hex, f) {
    const c = G.hexToRgb(hex).map((v) => G.clamp(Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f), 0, 255));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  };

  // localStorage wrapper (can fail in private mode / some webviews)
  // localStorage can throw (private mode, some webviews): keep an in-memory copy as a fallback
  const memStore = Object.create(null);
  G.store = {
    get(k, d) {
      try {
        const v = localStorage.getItem('bd91_' + k);
        if (v != null) return JSON.parse(v);
      } catch (e) { /* fall through */ }
      return k in memStore ? JSON.parse(memStore[k]) : d;
    },
    set(k, v) {
      memStore[k] = JSON.stringify(v);
      try { localStorage.setItem('bd91_' + k, memStore[k]); } catch (e) { /* ignore */ }
    },
    keys() {
      const ks = new Set(Object.keys(memStore));
      try {
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('bd91_') === 0) ks.add(k.slice(5)); }
      } catch (e) { /* ignore */ }
      return [...ks].sort();
    },
    clear() {
      for (const k of Object.keys(memStore)) delete memStore[k];
      try {
        const ks = [];
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('bd91_') === 0) ks.push(k); }
        for (const k of ks) localStorage.removeItem(k);
      } catch (e) { /* ignore */ }
    },
  };

  // settings
  const DEFAULTS = { halfLen: 150, difficulty: 1, weather: 'heavy', sfx: true, music: true, replays: true, vibrate: true, touchSize: 'normal', assist: false, assist2: [false, false] };
  G.defaultSettings = () => JSON.parse(JSON.stringify(DEFAULTS));
  G.settings = Object.assign(G.defaultSettings(), G.store.get('settings', {}));
  G.saveSettings = () => G.store.set('settings', G.settings);

  // ---------- short event log + frame rate (for the copyable report) ----------
  G.logLines = [];
  G.log = function (msg) {
    G.logLines.push({ t: Date.now(), scene: G.sceneName || '-', msg: String(msg).slice(0, 90) });
    if (G.logLines.length > 60) G.logLines.shift();
  };
  G.fpsHist = [];

  // ---------- screen ----------
  G.W = 320; G.H = 216; G.scale = 1;
  G.safe = { l: 0, r: 0, t: 0, b: 0 };
  G.portrait = false;
  let canvas, ctx, probe;

  G.initScreen = function () {
    canvas = document.getElementById('screen');
    ctx = canvas.getContext('2d', { alpha: false });
    G.canvas = canvas; G.ctx = ctx;
    probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
    document.body.appendChild(probe);
    G.resize();
    window.addEventListener('resize', G.resize);
    window.addEventListener('orientationchange', () => {
      try { G.log('orientation ' + (screen.orientation ? screen.orientation.type : window.orientation)); } catch (e) { /* ignore */ }
      setTimeout(G.resize, 250);
    });
  };

  G.resize = function () {
    const dpr = window.devicePixelRatio || 1;
    const cw = window.innerWidth, ch = window.innerHeight;
    const pw = Math.max(1, Math.round(cw * dpr)), ph = Math.max(1, Math.round(ch * dpr));
    const shortSide = Math.min(pw, ph), longSide = Math.max(pw, ph);
    let scale = Math.max(1, Math.round(shortSide / 216));
    // keep at least ~420 px of pitch in view on 4:3 / 16:10 tablets
    while (scale > 1 && longSide / scale < 420) scale--;
    G.W = Math.ceil(pw / scale);
    G.H = Math.ceil(ph / scale);
    if (G.W !== G.lastW || G.H !== G.lastH || scale !== G.lastScale) {
      G.log(`screen ${cw}x${ch} dpr ${+dpr.toFixed(2)} -> ${G.W}x${G.H} x${scale}${G.H > G.W ? ' portrait' : ''}`);
      G.lastW = G.W; G.lastH = G.H; G.lastScale = scale;
    }
    G.scale = scale;
    canvas.width = G.W;
    canvas.height = G.H;
    canvas.style.width = (G.W * scale) / dpr + 'px';
    canvas.style.height = (G.H * scale) / dpr + 'px';
    ctx.imageSmoothingEnabled = false;
    const cs = getComputedStyle(probe);
    const f = dpr / scale;
    const px = (v) => Math.ceil((parseFloat(v) || 0) * f);
    G.safe = { t: px(cs.paddingTop), r: px(cs.paddingRight), b: px(cs.paddingBottom), l: px(cs.paddingLeft) };
    G.portrait = G.H > G.W;
  };

  G.goFullscreen = function () {
    const el = document.documentElement;
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) return;
      const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen && el.webkitRequestFullscreen();
      const lock = () => {
        try {
          if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
        } catch (e) { /* ignore */ }
      };
      if (p && p.then) p.then(lock).catch(() => {});
      else lock();
    } catch (e) { /* ignore */ }
  };
  // ---------- Android niceties: wake lock + haptics ----------
  let wakeSentinel = null, wakeWanted = false;
  G.wakeLock = {
    async acquire() {
      wakeWanted = true;
      try {
        if (navigator.wakeLock && !wakeSentinel) {
          wakeSentinel = await navigator.wakeLock.request('screen');
          wakeSentinel.addEventListener('release', () => { wakeSentinel = null; });
        }
      } catch (e) { wakeSentinel = null; }
    },
    release() {
      wakeWanted = false;
      try { if (wakeSentinel) wakeSentinel.release(); } catch (e) { /* ignore */ }
      wakeSentinel = null;
    },
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      G.log(document.hidden ? 'app hidden' : 'app visible');
      if (!document.hidden && wakeWanted) G.wakeLock.acquire();
      if (document.hidden && G.scene && G.scene.onHide) G.scene.onHide();
    });
  }
  G.canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  G.vibrate = function (pattern) {
    if (!G.settings.vibrate || !G.canVibrate()) return;
    try { navigator.vibrate(pattern); } catch (e) { /* ignore */ }
  };

  G.isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  G.exitFullscreen = function () {
    try {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch (e) { /* ignore */ }
  };

  // ---------- drawing helpers ----------
  G.rect = (c, x, y, w, h, col) => {
    c.fillStyle = col;
    c.fillRect(Math.round(x), Math.round(y), w, h);
  };
  G.makeCanvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    return [c, x];
  };

  // ---------- scenes & loop ----------
  G.scenes = {};
  G.scene = null;
  G.sceneName = '';
  G.sceneTime = 0;
  G.setScene = function (name, params) {
    if (G.scene && G.scene.exit) G.scene.exit();
    G.scene = G.scenes[name];
    G.sceneName = name;
    G.sceneTime = 0;
    G.log('scene ' + name);
    if (G.scene.enter) G.scene.enter(params || {});
  };

  G.STEP = 1 / 60;
  G.frame = 0;
  let acc = 0, last = 0, fpsN = 0, fpsT0 = 0;

  function loop(ts) {
    requestAnimationFrame(loop);
    const t = ts / 1000;
    let dt = t - last;
    last = t;
    fpsN++;
    if (t - fpsT0 >= 1) {
      if (t - fpsT0 < 2 && fpsT0 > 0) { G.fpsHist.push(fpsN / (t - fpsT0)); if (G.fpsHist.length > 10) G.fpsHist.shift(); }
      fpsN = 0; fpsT0 = t;
    }
    if (dt > 0.25) dt = 0.25;
    if (dt < 0) dt = 0;
    acc += dt;
    let n = 0;
    while (acc >= G.STEP && n < 6) {
      G.input.poll();
      if (G.portrait) { if (G.scene && G.scene.onPortrait) G.scene.onPortrait(); }
      else if (G.scene && G.scene.update) G.scene.update(G.STEP);
      G.sceneTime += G.STEP;
      G.frame++;
      acc -= G.STEP;
      n++;
    }
    if (n >= 6) acc = 0;
    if (G.scene && G.scene.render) G.scene.render(ctx);
    if (G.portrait) G.drawRotateHint(ctx);
    if (G.overlay) G.overlay(ctx);
  }

  G.drawRotateHint = function (c) {
    const W = G.W, H = G.H;
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    const t = performance.now() / 1000;
    // a little phone that rotates
    const cx = W / 2, cy = H / 2 - 30;
    const a = (Math.sin(t * 2) * 0.5 + 0.5) * (Math.PI / 2);
    c.save();
    c.translate(cx, cy);
    c.rotate(-a);
    c.fillStyle = '#5577ee';
    c.fillRect(-12, -20, 24, 40);
    c.fillStyle = '#9fd0ff';
    c.fillRect(-10, -16, 20, 30);
    c.restore();
    G.font.draw(c, 'PLEASE ROTATE', W / 2, cy + 40, '#ffffff', { align: 'center' });
    G.font.draw(c, 'YOUR DEVICE', W / 2, cy + 50, '#ffffff', { align: 'center' });
  };

  G.start = function () {
    requestAnimationFrame((t) => {
      last = t / 1000;
      requestAnimationFrame(loop);
    });
  };
})();
