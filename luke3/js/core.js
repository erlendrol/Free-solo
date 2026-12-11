'use strict';
/* Core: namespace, utilities, storage, settings, screen (device resolution with a cap + adaptive quality),
   scene manager and main loop. Everything is drawn in CSS pixels (G.W x G.H); the canvas has G.rs canvas
   pixels per CSS pixel. */
(function () {
  const G = (window.G = window.G || {});
  G.VERSION = '1.0.0';

  // ---------- utils ----------
  G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  G.lerp = (a, b, t) => a + (b - a) * t;
  G.smooth = (t) => { t = G.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  G.fmt = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  // localStorage can throw (private mode, some webviews): keep an in-memory copy as a fallback
  const memStore = Object.create(null);
  const PFX = 'l3_';
  G.store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(PFX + k);
        if (v != null) return JSON.parse(v);
      } catch (e) { /* fall through */ }
      try { return k in memStore ? JSON.parse(memStore[k]) : d; } catch (e) { return d; }
    },
    set(k, v) {
      memStore[k] = JSON.stringify(v);
      try { localStorage.setItem(PFX + k, memStore[k]); } catch (e) { /* ignore */ }
    },
    del(k) {
      delete memStore[k];
      try { localStorage.removeItem(PFX + k); } catch (e) { /* ignore */ }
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
  const DEFAULTS = { music: true, sfx: true, haptics: true, quality: 'auto' };
  G.defaultSettings = () => JSON.parse(JSON.stringify(DEFAULTS));
  G.settings = Object.assign(G.defaultSettings(), G.store.get('settings', {}));
  G.saveSettings = () => G.store.set('settings', G.settings);

  G.logLines = [];
  G.log = function (msg) {
    G.logLines.push((G.sceneName || '-') + ': ' + String(msg).slice(0, 120));
    if (G.logLines.length > 80) G.logLines.shift();
  };

  // ---------- screen ----------
  G.W = 800; G.H = 500; G.rs = 1; G.dpr = 1;
  G.safe = { l: 0, r: 0, t: 0, b: 0 };
  G.portrait = false;
  G.quality = 0;               // 0 = full; each step lowers the resolution and some effects
  const Q_SCALE = [1, 0.82, 0.68, 0.55];
  G.MAX_PX = 3.4e6;            // canvas pixel budget (tablet at DPR 2 lands just under this)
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
    window.addEventListener('resize', () => G.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => G.resize(), 250));
  };

  G.resize = function (force) {
    const cw = Math.max(1, window.innerWidth), ch = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rs = dpr * (G.settings.quality === 'low' ? 0.7 : 1) * Q_SCALE[G.quality];
    if (cw * ch * rs * rs > G.MAX_PX) rs = Math.sqrt(G.MAX_PX / (cw * ch));
    rs = Math.max(0.5, rs);
    G.W = cw; G.H = ch; G.dpr = dpr; G.rs = rs;
    G.portrait = ch > cw * 1.05;
    const pw = Math.round(cw * rs), ph = Math.round(ch * rs);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    G.rsx = pw / cw; G.rsy = ph / ch;
    const cs = getComputedStyle(probe);
    G.safe = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
    // UI unit: comfortable sizes on phones and tablets alike
    G.u = G.clamp(Math.min(cw, ch) / 400, 0.85, 1.65);
    const key = cw + 'x' + ch + '@' + rs.toFixed(3);
    if (key !== G.lastKey || force) {
      G.lastKey = key;
      G.log(`screen ${cw}x${ch} dpr ${+(window.devicePixelRatio || 1).toFixed(2)} rs ${rs.toFixed(2)} q${G.quality}`);
      if (G.onResize) G.onResize();
    }
  };
  G.lowFx = () => G.quality >= 2 || G.settings.quality === 'low';

  // adaptive quality: watch the real frame interval in 2-second windows while playing; two slow windows in a row
  // (average interval above 20 ms) step the resolution down one notch
  G.perf = { acc: 0, n: 0, slow: 0, log: [] };
  G.watchPerf = function (dtMs) {
    if (G.settings.quality !== 'auto' || !G.scene || G.sceneName !== 'game' || G.scene.paused || document.hidden) { G.perf.acc = 0; G.perf.n = 0; return; }
    if (dtMs > 150) return;
    const P = G.perf;
    P.acc += dtMs; P.n++;
    if (P.acc >= 2000) {
      const avg = P.acc / P.n;
      P.acc = 0; P.n = 0;
      if (avg > 20) P.slow++; else P.slow = 0;
      if (P.slow >= 2 && G.quality < Q_SCALE.length - 1) {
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

  G.makeCanvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return [c, c.getContext('2d')];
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
  G.time = 0;
  let last = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    const t = ts / 1000;
    let dt = t - last;
    last = t;
    if (dt > 0.1) dt = 0.1;
    if (dt < 0) dt = 0;
    const t0 = performance.now();
    G.time += dt;
    G.input.poll(dt);
    if (G.scene && G.scene.update) G.scene.update(dt);
    G.sceneTime += dt;
    G.frame++;
    ctx.setTransform(G.rsx, 0, 0, G.rsy, 0, 0);
    if (G.scene && G.scene.render) G.scene.render(ctx);
    if (G.overlay) G.overlay(ctx);
    G.frameMs.push(performance.now() - t0);
    if (G.frameMs.length > 300) G.frameMs.shift();
    G.frameDt.push(dt * 1000);
    if (G.frameDt.length > 300) G.frameDt.shift();
    G.watchPerf(dt * 1000);
  }

  G.start = function () {
    requestAnimationFrame((t) => {
      last = t / 1000;
      requestAnimationFrame(loop);
    });
  };
})();
