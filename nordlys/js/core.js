'use strict';
/* Core: namespace, utilities, storage, settings, screen layout, scene manager, main loop */
(function () {
  const G = (window.G = window.G || {});
  G.VERSION = '0.4.0';

  // ---------- utils ----------
  G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  G.lerp = (a, b, t) => a + (b - a) * t;
  G.rand = (a = 0, b = 1) => a + Math.random() * (b - a);
  G.randi = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  G.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  G.fmt = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  // localStorage can throw (private mode, some webviews): keep an in-memory copy as a fallback
  const memStore = Object.create(null);
  const PFX = 'pb92_';
  G.store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(PFX + k);
        if (v != null) return JSON.parse(v);
      } catch (e) { /* fall through */ }
      return k in memStore ? JSON.parse(memStore[k]) : d;
    },
    set(k, v) {
      memStore[k] = JSON.stringify(v);
      try { localStorage.setItem(PFX + k, memStore[k]); } catch (e) { /* ignore */ }
    },
    clear() {
      for (const k of Object.keys(memStore)) delete memStore[k];
      try {
        const ks = [];
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(PFX) === 0) ks.push(k); }
        for (const k of ks) localStorage.removeItem(k);
      } catch (e) { /* ignore */ }
    },
  };

  // ---------- settings ----------
  const DEFAULTS = { mode: 'normal', music: 5, sfx: 8, haptics: true, shake: true, graphics: 'modern' };
  G.defaultSettings = () => JSON.parse(JSON.stringify(DEFAULTS));
  G.settings = Object.assign(G.defaultSettings(), G.store.get('settings', {}));
  G.saveSettings = () => G.store.set('settings', G.settings);

  G.logLines = [];
  G.log = function (msg) {
    G.logLines.push((G.sceneName || '-') + ': ' + String(msg).slice(0, 100));
    if (G.logLines.length > 80) G.logLines.shift();
  };

  // ---------- screen / layout ----------
  // UI is laid out in "virtual pixels" (G.W x G.H, an integer number of device pixels each, like the original
  // 1992 look). MODERN graphics: the canvas has G.k canvas pixels per virtual pixel (device resolution, lowered by
  // the adaptive quality), the table is drawn smoothly at G.zoom virtual px per table unit.
  // 1992 graphics: one canvas pixel per virtual pixel, scaled up by CSS with crisp pixels, table at zoom 1.
  G.TW = 256; G.TH = 880;
  G.W = 640; G.H = 400; G.scale = 1; G.k = 1; G.zoom = 1;
  G.safe = { l: 0, r: 0, t: 0, b: 0 };
  G.portrait = false;
  G.L = null; // layout rectangles
  G.quality = 0; // 0 = full; each step lowers the canvas resolution / effects
  G.MAX_PX = 4.7e6;
  let canvas, ctx, probe;

  G.retro = () => G.settings.graphics === '1992';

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
    window.addEventListener('resize', () => G.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => G.resize(), 250));
  };

  G.resize = function (force) {
    const dpr = window.devicePixelRatio || 1;
    const cw = window.innerWidth, ch = window.innerHeight;
    const pw = Math.max(1, Math.round(cw * dpr)), ph = Math.max(1, Math.round(ch * dpr));
    const portrait = ph > pw * 1.05;
    let scale;
    if (portrait) {
      // the table fills the width
      scale = Math.max(1, Math.floor(pw / 260));
    } else {
      // side panels for the display and artwork
      scale = Math.max(1, Math.round(ph / 390));
      while (scale > 1 && pw / scale < 256 + 120) scale--;
    }
    G.W = Math.ceil(pw / scale);
    G.H = Math.ceil(ph / scale);
    G.scale = scale;
    G.dpr = dpr;
    G.portrait = portrait;
    const retro = G.retro();
    let k = 1;
    if (!retro) {
      k = Math.max(1, scale - G.quality);
      while (k > 1 && G.W * G.H * k * k > G.MAX_PX) k--;
    }
    G.k = k;
    canvas.width = G.W * k;
    canvas.height = G.H * k;
    canvas.style.width = (G.W * scale) / dpr + 'px';
    canvas.style.height = (G.H * scale) / dpr + 'px';
    canvas.style.imageRendering = retro ? 'pixelated' : 'auto';
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const cs = getComputedStyle(probe);
    const f = dpr / scale;
    const px = (v) => Math.ceil((parseFloat(v) || 0) * f);
    G.safe = { t: px(cs.paddingTop), r: px(cs.paddingRight), b: px(cs.paddingBottom), l: px(cs.paddingLeft) };
    G.computeLayout();
    const key = G.W + 'x' + G.H + 'x' + scale + 'k' + k + (retro ? 'r' : '');
    if (key !== G.lastKey || force) { G.lastKey = key; G.log(`screen ${cw}x${ch} dpr ${+dpr.toFixed(2)} -> ${G.W}x${G.H} x${scale} k${k} zoom ${G.zoom.toFixed(2)}${retro ? ' 1992' : ''}`); if (G.onResize) G.onResize(); }
  };

  G.computeLayout = function () {
    const W = G.W, H = G.H, s = G.safe, retro = G.retro();
    const L = {};
    if (G.portrait) {
      const dmdH = 48;
      L.dmd = { x: Math.floor((W - 192) / 2), y: s.t + 3, pitch: 2 };
      L.top = { x: 0, y: 0, w: W, h: s.t + dmdH + 6 };
      const vh = H - L.top.h - s.b;
      if (retro) { G.zoom = 1; L.view = { x: Math.floor((W - 256) / 2), y: L.top.h, w: 256, h: vh }; }
      else { G.zoom = W / 256; L.view = { x: 0, y: L.top.h, w: W, h: vh }; }
      L.pause = { x: W - 22 - s.r, y: s.t + 2, w: 20, h: 20 };
      L.panelL = null; L.panelR = null;
    } else {
      // landscape: more of the table in view than before, but never a ball smaller than ~10 css px
      const zMin = (10.5 * G.dpr) / (9 * G.scale);
      G.zoom = retro ? 1 : G.clamp(H / 470, Math.min(zMin, 1.3), 1.3);
      const vw = Math.ceil(256 * G.zoom);
      L.view = { x: Math.floor((W - vw) / 2), y: 0, w: vw, h: H };
      const pw = L.view.x;
      L.panelL = { x: 0, y: 0, w: pw, h: H };
      L.panelR = { x: L.view.x + vw, y: 0, w: W - L.view.x - vw, h: H };
      const pitch = pw - s.l >= 192 ? 2 : 1;
      const dw = 96 * pitch;
      L.dmd = { x: Math.max(s.l, Math.floor((pw - dw) / 2)), y: Math.max(8, s.t + 8), pitch };
      L.pause = { x: W - 24 - s.r, y: s.t + 4, w: 20, h: 20 };
    }
    G.L = L;
  };

  // adaptive quality: watch the real frame interval in 2-second windows while playing; two slow windows in a row
  // (average interval above 20.5 ms, i.e. frames regularly missed) step the canvas resolution down one notch
  G.perf = { acc: 0, n: 0, slow: 0, log: [] };
  G.watchPerf = function (dtMs) {
    if (!G.scene || G.sceneName !== 'game' || G.scene.paused || G.retro() || document.hidden) return;
    if (dtMs > 150) return;
    const P = G.perf;
    P.acc += dtMs; P.n++;
    if (P.acc >= 2000) {
      const avg = P.acc / P.n;
      P.acc = 0; P.n = 0;
      if (avg > 20.5) P.slow++; else P.slow = 0;
      if (P.slow >= 2 && G.quality < 3 && G.k > 1) {
        P.slow = 0;
        G.quality++;
        P.log.push(Math.round(avg * 10) / 10);
        G.log('quality down -> ' + G.quality + ' (avg ' + avg.toFixed(1) + ' ms)');
        G.resize(true);
      }
    }
  };

  G.goFullscreen = function () {
    const el = document.documentElement;
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) return;
      const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen && el.webkitRequestFullscreen();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* ignore */ }
  };
  G.isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  G.exitFullscreen = function () {
    try {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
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
  document.addEventListener('visibilitychange', () => {
    G.log(document.hidden ? 'hidden' : 'visible');
    if (!document.hidden && wakeWanted) G.wakeLock.acquire();
    if (document.hidden && G.scene && G.scene.onHide) G.scene.onHide();
  });
  G.vibrate = function (pattern) {
    if (!G.settings.haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ignore */ }
  };

  // ---------- drawing helpers ----------
  G.makeCanvas = (w, h, opts) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    const x = c.getContext('2d', opts);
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

  G.frame = 0;
  G.frameMs = [];
  G.frameDt = [];
  let last = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    const t = ts / 1000;
    let dt = t - last;
    last = t;
    if (dt > 0.1) dt = 0.1;
    if (dt < 0) dt = 0;
    const t0 = performance.now();
    G.input.poll(dt);
    if (G.scene && G.scene.update) G.scene.update(dt);
    G.sceneTime += dt;
    G.frame++;
    ctx.setTransform(G.k, 0, 0, G.k, 0, 0);
    ctx.imageSmoothingEnabled = false;
    if (G.scene && G.scene.render) G.scene.render(ctx);
    if (G.overlay) G.overlay(ctx);
    G.frameMs.push(performance.now() - t0);
    if (G.frameMs.length > 240) G.frameMs.shift();
    G.frameDt.push(dt * 1000);
    if (G.frameDt.length > 240) G.frameDt.shift();
    G.watchPerf(dt * 1000);
  }

  G.start = function () {
    requestAnimationFrame((t) => {
      last = t / 1000;
      requestAnimationFrame(loop);
    });
  };
})();
