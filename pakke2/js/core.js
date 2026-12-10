'use strict';
/* Core: namespace, utilities, storage, settings, screen layout, scene manager, main loop */
(function () {
  const G = (window.G = window.G || {});
  G.VERSION = '0.1.0';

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
  const DEFAULTS = { mode: 'normal', music: 7, sfx: 8, haptics: true, shake: true };
  G.defaultSettings = () => JSON.parse(JSON.stringify(DEFAULTS));
  G.settings = Object.assign(G.defaultSettings(), G.store.get('settings', {}));
  G.saveSettings = () => G.store.set('settings', G.settings);

  G.logLines = [];
  G.log = function (msg) {
    G.logLines.push((G.sceneName || '-') + ': ' + String(msg).slice(0, 100));
    if (G.logLines.length > 80) G.logLines.shift();
  };

  // ---------- screen / layout ----------
  // The table is TW x TH internal pixels. Integer scaling; the canvas covers the whole window.
  G.TW = 256; G.TH = 640;
  G.W = 640; G.H = 400; G.scale = 1;
  G.safe = { l: 0, r: 0, t: 0, b: 0 };
  G.portrait = false;
  G.L = null; // layout rectangles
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
    window.addEventListener('orientationchange', () => setTimeout(G.resize, 250));
  };

  G.resize = function () {
    const dpr = window.devicePixelRatio || 1;
    const cw = window.innerWidth, ch = window.innerHeight;
    const pw = Math.max(1, Math.round(cw * dpr)), ph = Math.max(1, Math.round(ch * dpr));
    const portrait = ph > pw * 1.05;
    let scale;
    if (portrait) {
      // the table fills the width
      scale = Math.max(1, Math.floor(pw / (G.TW + 4)));
    } else {
      // roughly 360-420 px of table height in view, side panels for the display and artwork
      scale = Math.max(1, Math.round(ph / 390));
      while (scale > 1 && pw / scale < G.TW + 120) scale--;
    }
    G.W = Math.ceil(pw / scale);
    G.H = Math.ceil(ph / scale);
    G.scale = scale;
    G.dpr = dpr;
    G.portrait = portrait;
    canvas.width = G.W;
    canvas.height = G.H;
    canvas.style.width = (G.W * scale) / dpr + 'px';
    canvas.style.height = (G.H * scale) / dpr + 'px';
    ctx.imageSmoothingEnabled = false;
    const cs = getComputedStyle(probe);
    const f = dpr / scale;
    const px = (v) => Math.ceil((parseFloat(v) || 0) * f);
    G.safe = { t: px(cs.paddingTop), r: px(cs.paddingRight), b: px(cs.paddingBottom), l: px(cs.paddingLeft) };
    G.computeLayout();
    const key = G.W + 'x' + G.H + 'x' + scale;
    if (key !== G.lastKey) { G.lastKey = key; G.log(`screen ${cw}x${ch} dpr ${+dpr.toFixed(2)} -> ${G.W}x${G.H} x${scale}`); }
    if (G.onResize) G.onResize();
  };

  G.computeLayout = function () {
    const W = G.W, H = G.H, s = G.safe;
    const L = {};
    if (G.portrait) {
      const dmdH = 48;
      L.dmd = { x: Math.floor((W - 192) / 2), y: s.t + 3, pitch: 2 };
      L.top = { x: 0, y: 0, w: W, h: s.t + dmdH + 6 };
      L.view = { x: Math.floor((W - G.TW) / 2), y: L.top.h, w: G.TW, h: H - L.top.h - s.b };
      L.pause = { x: W - 22 - s.r, y: s.t + 2, w: 20, h: 20 };
      L.panelL = null; L.panelR = null;
    } else {
      L.view = { x: Math.floor((W - G.TW) / 2), y: 0, w: G.TW, h: H };
      const pw = L.view.x;
      L.panelL = { x: 0, y: 0, w: pw, h: H };
      L.panelR = { x: L.view.x + G.TW, y: 0, w: W - L.view.x - G.TW, h: H };
      const pitch = pw - s.l >= 200 ? 2 : 1;
      const dw = 96 * pitch;
      L.dmd = { x: Math.max(s.l, Math.floor((pw - dw) / 2)), y: Math.max(8, s.t + 8), pitch };
      L.pause = { x: W - 24 - s.r, y: s.t + 4, w: 20, h: 20 };
    }
    G.L = L;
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

  G.frame = 0;
  G.frameMs = [];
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
    if (G.scene && G.scene.render) G.scene.render(ctx);
    if (G.overlay) G.overlay(ctx);
    G.frameMs.push(performance.now() - t0);
    if (G.frameMs.length > 240) G.frameMs.shift();
  }

  G.start = function () {
    requestAnimationFrame((t) => {
      last = t / 1000;
      requestAnimationFrame(loop);
    });
  };
})();
