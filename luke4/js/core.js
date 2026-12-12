'use strict';
/* Core: namespace, utilities, storage, settings, screen (two canvases: the world in WebGL underneath, the
   interface in 2D on top, both at device resolution with a cap + adaptive quality), scene manager and loop.
   Everything is laid out in CSS pixels (G.W x G.H); the canvases have G.rs pixels per CSS pixel. */
(function () {
  const G = (window.G = window.G || {});
  G.VERSION = '1.0.1';

  // ---------- utils ----------
  G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  G.lerp = (a, b, t) => a + (b - a) * t;
  G.smooth = (t) => { t = G.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  G.RNG = function (seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  G.fmtTime = (s, dec) => {
    s = Math.max(0, s);
    const m = Math.floor(s / 60), r = s - m * 60;
    const d = dec == null ? 2 : dec;
    const sec = r.toFixed(d).padStart(d ? 3 + d : 2, '0');
    return m + ':' + sec;
  };
  G.fmtClock = (min) => {
    min = Math.max(0, Math.floor(min));
    const h = Math.floor(min / 60) % 24, m = min % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  };

  // localStorage can throw (private mode, some webviews): keep an in-memory copy as a fallback
  const memStore = Object.create(null);
  const PFX = 'l4_';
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
  const DEFAULTS = {
    music: 7, sfx: 8, haptics: true, quality: 'auto', fps: false, fullscreen: true,
    steer: 'touch', gearbox: 'auto', units: 'kmh', station: 0, car: 0, colors: {},
  };
  G.defaultSettings = () => JSON.parse(JSON.stringify(DEFAULTS));
  G.loadSettings = function () {
    const s = Object.assign(G.defaultSettings(), G.store.get('settings', {}));
    if (typeof s.music !== 'number') s.music = s.music ? 7 : 0;
    if (typeof s.sfx !== 'number') s.sfx = s.sfx ? 8 : 0;
    s.music = G.clamp(Math.round(s.music), 0, 10); s.sfx = G.clamp(Math.round(s.sfx), 0, 10);
    if (['touch', 'tilt'].indexOf(s.steer) < 0) s.steer = 'touch';
    if (['auto', 'manual'].indexOf(s.gearbox) < 0) s.gearbox = 'auto';
    if (['kmh', 'mph'].indexOf(s.units) < 0) s.units = 'kmh';
    if (!s.colors || typeof s.colors !== 'object') s.colors = {};
    return s;
  };
  G.settings = G.loadSettings();
  G.saveSettings = () => G.store.set('settings', G.settings);

  G.logLines = [];
  G.log = function (msg) {
    G.logLines.push((G.sceneName || '-') + ': ' + String(msg).slice(0, 140));
    if (G.logLines.length > 80) G.logLines.shift();
  };

  // ---------- screen ----------
  G.W = 800; G.H = 500; G.rs = 1; G.dpr = 1;
  G.safe = { l: 0, r: 0, t: 0, b: 0 };
  G.portrait = false;
  // Quality steps. dpr: cap on canvas pixels per CSS pixel; px: pixel budget; dist: road draw distance in
  // segments; fx: 2 = all effects, 1 = fewer flakes/particles, aurora at a lower rate.
  // A Tab S6 (1280x800 CSS at DPR 2) gets 2332x1458 on HIGH (3.4 Mpx), 1920x1200 on MEDIUM.
  G.QSTEPS = [
    { id: 'HIGH', dpr: 2, px: 3.4e6, dist: 250, fx: 2 },
    { id: 'MEDIUM', dpr: 1.5, px: 2.4e6, dist: 215, fx: 2 },
    { id: 'LOW', dpr: 1.2, px: 1.5e6, dist: 185, fx: 1 },
    { id: 'LOWEST', dpr: 1, px: 1.0e6, dist: 160, fx: 1 },
  ];
  const FIXED = { high: 0, medium: 1, low: 2 };
  G.autoStart = () => { try { return window.matchMedia('(pointer: coarse)').matches ? 1 : 0; } catch (e) { return 0; } };
  G.quality = 0;
  G.MAX_PX = null;
  G.q = () => G.QSTEPS[G.quality];
  let canvas, ctx, glc, probe;

  G.initScreen = function () {
    glc = document.getElementById('world');
    canvas = document.getElementById('screen');
    ctx = canvas.getContext('2d');
    G.canvas = canvas; G.ctx = ctx; G.glCanvas = glc;
    probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
    document.body.appendChild(probe);
    G.applyQuality(false);
    G.resize();
    window.addEventListener('resize', () => G.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => G.resize(), 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => G.resize());
  };

  G.resize = function (force) {
    let cw = Math.max(1, window.innerWidth), ch = Math.max(1, window.innerHeight);
    // with a browser toolbar that may slide over the page (Firefox on Android), the visible part is what counts
    const vv = window.visualViewport;
    if (vv && Math.abs(vv.scale - 1) < 0.01 && vv.width > 50 && vv.height > 50) {
      cw = Math.min(cw, Math.round(vv.width)); ch = Math.min(ch, Math.round(vv.height));
    }
    const Q = G.q();
    const dpr = window.devicePixelRatio || 1;
    let rs = Math.min(dpr, Q.dpr);
    const maxPx = G.MAX_PX || Q.px;
    if (cw * ch * rs * rs > maxPx) rs = Math.sqrt(maxPx / (cw * ch));
    rs = Math.max(0.25, rs);
    G.W = cw; G.H = ch; G.dpr = dpr; G.rs = rs;
    G.portrait = ch > cw * 1.05;
    const pw = Math.round(cw * rs), ph = Math.round(ch * rs);
    for (const c of [canvas, glc]) {
      if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
      c.style.width = cw + 'px';
      c.style.height = ch + 'px';
    }
    G.rsx = pw / cw; G.rsy = ph / ch;
    const cs = getComputedStyle(probe);
    G.safe = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
    G.u = G.clamp(Math.min(cw, ch) / 400, 0.85, 1.65);
    const key = cw + 'x' + ch + '@' + rs.toFixed(3);
    if (key !== G.lastKey || force) {
      G.lastKey = key;
      G.log(`screen ${cw}x${ch} dpr ${+dpr.toFixed(2)} rs ${rs.toFixed(2)} ${G.q().id}`);
      if (G.onResize) G.onResize();
    }
  };
  G.lowFx = () => G.q().fx < 2;

  G.applyQuality = function (force) {
    const s = G.settings.quality;
    const P = G.perf;
    P.start = s in FIXED ? FIXED[s] : G.autoStart();
    P.win.length = 0; P.sum = 0; P.t = 0; P.good = 0; P.cool = 1500; P.ban = {}; P.upAt = -1e9;
    if (G.quality !== P.start || force) { G.quality = P.start; if (canvas) G.resize(true); }
  };

  // Adaptive quality (AUTO), as in KJELKENATT: sustained slow frames (avg > 18 ms with >= 8 % above 25 ms, or
  // avg > 24 ms) step down at once; single hitches do not. Back up only after 30 s of smooth frames, never past
  // the starting step, and a step that failed within 12 s of being tried is not tried again this session.
  G.perf = { win: [], sum: 0, long: 0, t: 0, good: 0, cool: 1500, ban: {}, upAt: -1e9, start: 0, log: [], now: 0 };
  G.setQualityStep = function (q, why) {
    const P = G.perf;
    q = G.clamp(q, 0, G.QSTEPS.length - 1);
    if (q === G.quality) return;
    if (q > G.quality && P.now - P.upAt < 12000) P.ban[G.quality] = true;
    if (q < G.quality) P.upAt = P.now;
    P.log.push((q > G.quality ? 'down ' : 'up ') + G.QSTEPS[q].id + ' at ' + (P.now / 1000).toFixed(1) + ' s' + (why ? ', ' + why : ''));
    G.log('quality ' + G.QSTEPS[G.quality].id + ' -> ' + G.QSTEPS[q].id + (why ? ' (' + why + ')' : ''));
    G.quality = q;
    P.win.length = 0; P.sum = 0; P.t = 0; P.good = 0; P.cool = 1500;
    G.resize(true);
  };
  G.watchPerf = function (dtMs) {
    const P = G.perf;
    P.now += dtMs;
    if (G.settings.quality !== 'auto' || document.hidden) { P.win.length = 0; P.sum = 0; P.good = 0; return; }
    if (dtMs > 150) { if (++P.long < 3) return; dtMs = 150; } else P.long = 0;
    if (P.cool > 0) { P.cool -= dtMs; return; }
    P.win.push(dtMs); P.sum += dtMs;
    while (P.sum > 1000 && P.win.length > 12) P.sum -= P.win.shift();
    P.t += dtMs;
    if (P.t < 500 || P.sum < 750) return;
    P.t = 0;
    let sum = 0, slow = 0;
    for (const v of P.win) { sum += v; if (v > 25) slow++; }
    const avg = sum / P.win.length, slowFrac = slow / P.win.length;
    if ((avg > 18 && slowFrac >= 0.08) || avg > 24) {
      if (G.quality < G.QSTEPS.length - 1) G.setQualityStep(G.quality + 1, 'avg ' + avg.toFixed(1) + ' ms, ' + Math.round(slowFrac * 100) + '% > 25 ms');
      return;
    }
    if (avg < 17.4 && slowFrac < 0.02) P.good += 500; else P.good = 0;
    if (P.good >= 30000 && G.quality > P.start && !P.ban[G.quality - 1]) G.setQualityStep(G.quality - 1, 'smooth for 30 s');
  };

  G.stats = function (n) {
    const a = G.frameDt.slice(-n), b = G.frameMs.slice(-n);
    if (!a.length) return null;
    const s = a.slice().sort((x, y) => x - y);
    const avg = a.reduce((x, y) => x + y, 0) / a.length;
    return { fps: 1000 / avg, avg, p95: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))], js: b.reduce((x, y) => x + y, 0) / b.length };
  };

  G.isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  G.isStandalone = () => {
    try { return window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: standalone)').matches; } catch (e) { return false; }
  };
  G.exitFullscreen = function () {
    try { const p = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen && document.webkitExitFullscreen(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
  };
  // on touch devices in a browser tab (Firefox and Chrome alike), driving goes fullscreen: the toolbar and the
  // navigation bar take a lot of height. Must be called from a tap (user activation).
  G.maybeFullscreen = function () {
    if (G.settings.fullscreen && G.input && G.input.touchSeen && !G.isStandalone() && !G.isFullscreen()) G.goFullscreen();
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

  G.baseT = (c) => c.setTransform(G.rsx, 0, 0, G.rsy, 0, 0);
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
    G.perf.cool = Math.max(G.perf.cool, 800);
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
    const rawMs = Math.max(0, dt * 1000);
    if (dt > 0.1) dt = 0.1;
    if (dt < 0) dt = 0;
    const t0 = performance.now();
    G.time += dt;
    G.input.poll(dt);
    if (G.scene && G.scene.update) G.scene.update(dt);
    G.sceneTime += dt;
    G.frame++;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(G.rsx, 0, 0, G.rsy, 0, 0);
    if (G.scene && G.scene.render) G.scene.render(ctx);
    if (G.overlay) G.overlay(ctx);
    G.frameMs.push(performance.now() - t0);
    if (G.frameMs.length > 300) G.frameMs.shift();
    G.frameDt.push(Math.min(rawMs, 1000));
    if (G.frameDt.length > 300) G.frameDt.shift();
    G.watchPerf(rawMs);
  }

  G.start = function () {
    requestAnimationFrame((t) => {
      last = t / 1000;
      requestAnimationFrame(loop);
    });
  };
})();
