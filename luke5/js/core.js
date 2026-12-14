'use strict';
/* Core: namespace, utilities, storage, settings, screen (the 3D world in WebGL underneath, the interface/TV graphics
   in 2D on top, both at device resolution with a cap + adaptive quality), scene manager, loop, and the capture mode
   used by the tools (G.capture: the loop stops and G.stepFrames(n, dt) advances the game deterministically;
   G.grab() returns the composited frame as a JPEG data URL). Layout in CSS pixels (G.W x G.H). */
(function () {
  const G = (window.G = window.G || {});
  G.VERSION = '2.0.0';

  // ---------- utils ----------
  G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  G.lerp = (a, b, t) => a + (b - a) * t;
  G.smooth = (t) => { t = G.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  G.damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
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
  // numbers and places in the player's language (KAL, js/lang.js): 12,5 / 3. in Norwegian, 12.5 / 3rd in English
  G.DEC = KAL.t(',', '.');
  G.fmt1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace('.', G.DEC);
  G.fmtD = (d) => (d % 1 ? d.toFixed(1).replace('.', G.DEC) : String(d)) + ' m';
  G.ord = (n) => (KAL.en ? n + ((n % 100 > 10 && n % 100 < 14) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th') : n + '.');
  G.ORD = (n) => G.ord(n).toUpperCase();

  // localStorage can throw (private mode, some webviews): keep an in-memory copy as a fallback
  const memStore = Object.create(null);
  const PFX = 'l5v2_';
  G.store = {
    get(k, d) {
      try { const v = localStorage.getItem(PFX + k); if (v != null) return JSON.parse(v); } catch (e) { /* fall through */ }
      try { return k in memStore ? JSON.parse(memStore[k]) : d; } catch (e) { return d; }
    },
    set(k, v) { memStore[k] = JSON.stringify(v); try { localStorage.setItem(PFX + k, memStore[k]); } catch (e) { /* ignore */ } },
    del(k) { delete memStore[k]; try { localStorage.removeItem(PFX + k); } catch (e) { /* ignore */ } },
    clear() {
      for (const k of Object.keys(memStore)) delete memStore[k];
      try { const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(PFX) === 0) ks.push(k); } for (const k of ks) localStorage.removeItem(k); } catch (e) { /* ignore */ }
    },
  };

  // ---------- settings ----------
  const DEFAULTS = { music: 6, sfx: 8, haptics: true, quality: 'auto', fps: false, fullscreen: true, scheme: 'balance', balance: 'normal', sens: 'mid', aids: true, hill: 'fly', replays: true, flightCam: 'auto' };
  G.BALANCE_D = { calm: 0.42, normal: 0.6, wild: 0.9 };
  G.SENS = { low: 0.12, mid: 0.2, high: 0.3 };
  G.defaultSettings = () => JSON.parse(JSON.stringify(DEFAULTS));
  G.loadSettings = function () {
    const s = Object.assign(G.defaultSettings(), G.store.get('settings', {}));
    s.music = G.clamp(Math.round(+s.music || 0), 0, 10); s.sfx = G.clamp(Math.round(+s.sfx || 0), 0, 10);
    if (['balance', 'glide', 'pulse'].indexOf(s.scheme) < 0) s.scheme = 'balance';
    if (!(s.balance in G.BALANCE_D)) s.balance = 'normal';
    if (!(s.sens in G.SENS)) s.sens = 'mid';
    if (['auto', 'tv', 'side'].indexOf(s.flightCam) < 0) s.flightCam = 'auto';
    if (['auto', 'high', 'medium', 'low'].indexOf(s.quality) < 0) s.quality = 'auto';
    return s;
  };
  G.settings = G.loadSettings();
  G.saveSettings = () => G.store.set('settings', G.settings);

  G.logLines = [];
  G.log = function (msg) { G.logLines.push((G.sceneName || '-') + ': ' + String(msg).slice(0, 160)); if (G.logLines.length > 120) G.logLines.shift(); };

  // ---------- screen & quality ----------
  G.W = 800; G.H = 500; G.rs = 1; G.dpr = 1; G.safe = { l: 0, r: 0, t: 0, b: 0 }; G.portrait = false;
  // dpr: cap on GL pixels per CSS pixel; px: pixel budget for the 3D view; geometry density (trees, crowd) is set
  // when a venue is built; snow/beams/shadow/fx can change on the fly. A Tab S6 in Firefox (1280x690 visible) gets
  // 2048x1104 on HIGH, 1664x897 on MEDIUM, 1280x690 on LOW. fig: how finely the athletes are sculpted (they are
  // rebuilt every frame): 2 = everyone near the camera in full, 1 = only the one you play, 0 = nobody.
  G.QSTEPS = [
    { id: 'HIGH', dpr: 1.6, px: 2.6e6, trees: 1, crowd: 1, snow: 1, beams: 1, shadow: 2, fx: 2, ui: 2, fig: 2 },
    { id: 'MEDIUM', dpr: 1.3, px: 1.7e6, trees: 0.8, crowd: 1, snow: 0.75, beams: 1, shadow: 2, fx: 2, ui: 1.6, fig: 2 },
    { id: 'LOW', dpr: 1.0, px: 1.0e6, trees: 0.6, crowd: 0.75, snow: 0.5, beams: 0.6, shadow: 1, fx: 1, ui: 1.25, fig: 1 },
    { id: 'LOWEST', dpr: 0.8, px: 0.66e6, trees: 0.45, crowd: 0.6, snow: 0.35, beams: 0, shadow: 0, fx: 1, ui: 1, fig: 0 },
  ];
  const FIXED = { high: 0, medium: 1, low: 2 };
  G.autoStart = () => { try { return window.matchMedia('(pointer: coarse)').matches ? 1 : 0; } catch (e) { return 0; } };
  G.quality = 0; G.MAX_PX = null;
  G.q = () => G.QSTEPS[G.quality];
  let canvas, ctx, glc, probe;

  G.initScreen = function () {
    glc = document.getElementById('world');
    canvas = document.getElementById('screen');
    ctx = canvas.getContext('2d');
    G.canvas = canvas; G.ctx = ctx; G.glCanvas = glc;
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
    document.body.appendChild(probe);
    G.applyQuality(false);
    G.resize();
    window.addEventListener('resize', () => G.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => G.resize(), 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => G.resize());
  };
  G.resize = function (force) {
    let cw = Math.max(1, window.innerWidth), ch = Math.max(1, window.innerHeight);
    const vv = window.visualViewport;
    if (vv && Math.abs(vv.scale - 1) < 0.01 && vv.width > 50 && vv.height > 50) { cw = Math.min(cw, Math.round(vv.width)); ch = Math.min(ch, Math.round(vv.height)); }
    const Q = G.q();
    const dpr = window.devicePixelRatio || 1;
    let rs = Math.min(dpr, Q.dpr);
    const maxPx = G.MAX_PX || Q.px;
    if (cw * ch * rs * rs > maxPx) rs = Math.sqrt(maxPx / (cw * ch));
    rs = Math.max(0.25, rs);
    // the 2D layer (text, TV graphics) keeps a sharper resolution than the 3D view
    const us = Math.max(rs, Math.min(dpr, Q.ui));
    G.W = cw; G.H = ch; G.dpr = dpr; G.rs = rs; G.us = us;
    G.portrait = ch > cw * 1.05;
    const pw = Math.round(cw * rs), ph = Math.round(ch * rs), uw = Math.round(cw * us), uh = Math.round(ch * us);
    if (glc.width !== pw || glc.height !== ph) { glc.width = pw; glc.height = ph; }
    if (canvas.width !== uw || canvas.height !== uh) { canvas.width = uw; canvas.height = uh; }
    for (const c of [canvas, glc]) { c.style.width = cw + 'px'; c.style.height = ch + 'px'; }
    G.rsx = uw / cw; G.rsy = uh / ch;
    const cs = getComputedStyle(probe);
    G.safe = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
    G.u = G.clamp(Math.min(cw, ch) / 400, 0.85, 1.65);
    const key = cw + 'x' + ch + '@' + rs.toFixed(3);
    if (key !== G.lastKey || force) { G.lastKey = key; G.log(`screen ${cw}x${ch} dpr ${+dpr.toFixed(2)} rs ${rs.toFixed(2)} ${G.q().id}`); if (G.onResize) G.onResize(); }
  };
  G.applyQuality = function (force) {
    const s = G.settings.quality, P = G.perf;
    P.start = s in FIXED ? FIXED[s] : G.autoStart();
    P.win.length = 0; P.sum = 0; P.t = 0; P.good = 0; P.cool = 1500; P.ban = {}; P.upAt = -1e9;
    if (G.quality !== P.start || force) { G.quality = P.start; if (canvas) G.resize(true); }
  };
  // AUTO (as in KJELKENATT/HEIMOVER): sustained slow frames step down at once, single hitches do not; back up only
  // after 30 s of smooth frames, never past the starting step; a step that failed within 12 s is not retried.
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
    if (G.settings.quality !== 'auto' || document.hidden || G.capture) { P.win.length = 0; P.sum = 0; P.good = 0; return; }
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
    if ((avg > 18 && slowFrac >= 0.08) || avg > 24) { if (G.quality < G.QSTEPS.length - 1) G.setQualityStep(G.quality + 1, 'avg ' + avg.toFixed(1) + ' ms, ' + Math.round(slowFrac * 100) + '% > 25 ms'); return; }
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
  G.isStandalone = () => { try { return window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: standalone)').matches; } catch (e) { return false; } };
  G.maybeFullscreen = function () { if (G.settings.fullscreen && G.input && G.input.touchSeen && !G.isStandalone() && !G.isFullscreen()) G.goFullscreen(); };
  G.goFullscreen = function () {
    const el = document.documentElement;
    try { if (G.isFullscreen()) return; const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen && el.webkitRequestFullscreen(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
  };

  // ---------- Android niceties: wake lock + haptics ----------
  let wakeSentinel = null, wakeWanted = false;
  G.wakeLock = {
    async acquire() { wakeWanted = true; try { if (navigator.wakeLock && !wakeSentinel) { wakeSentinel = await navigator.wakeLock.request('screen'); wakeSentinel.addEventListener('release', () => { wakeSentinel = null; }); } } catch (e) { wakeSentinel = null; } },
    release() { wakeWanted = false; try { if (wakeSentinel) wakeSentinel.release(); } catch (e) { /* ignore */ } wakeSentinel = null; },
  };
  document.addEventListener('visibilitychange', () => {
    G.log(document.hidden ? 'hidden' : 'visible');
    if (!document.hidden && wakeWanted) G.wakeLock.acquire();
    if (document.hidden && G.scene && G.scene.onHide) G.scene.onHide();
  });
  G.vibrate = function (pattern) { if (!G.settings.haptics) return; try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ignore */ } };
  G.makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return [c, c.getContext('2d')]; };

  // ---------- scenes & loop ----------
  G.scenes = {}; G.scene = null; G.sceneName = ''; G.sceneTime = 0;
  G.setScene = function (name, params) {
    if (G.scene && G.scene.exit) G.scene.exit();
    G.scene = G.scenes[name]; G.sceneName = name; G.sceneTime = 0;
    G.perf.cool = Math.max(G.perf.cool, 800);
    G.log('scene ' + name);
    if (G.scene.enter) G.scene.enter(params || {});
  };
  G.frame = 0; G.frameMs = []; G.frameDt = []; G.time = 0;
  G.capture = null;       // { manual: true } in the capture tools
  G.timeScale = 1;        // the tests slow the game down on a software renderer
  function tick(dt, rawMs, noRender) {
    const t0 = performance.now();
    G.time += dt;
    G.input.poll(dt);
    if (G.scene && G.scene.update) G.scene.update(dt);
    G.sceneTime += dt;
    G.frame++;
    if (noRender) { if (G.scene && G.scene.simOnly) G.scene.simOnly(dt); return; }
    if (G.scene && G.scene.render3d) G.scene.render3d(dt);
    // (G.no2d and G.onFrame belong to the performance test, bench.js: the 2D layer left alone; every frame's interval)
    if (!G.no2d) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(G.rsx, 0, 0, G.rsy, 0, 0);
      if (G.scene && G.scene.render) G.scene.render(ctx);
      if (G.overlay) G.overlay(ctx);
    }
    G.frameMs.push(performance.now() - t0); if (G.frameMs.length > 300) G.frameMs.shift();
    G.frameDt.push(Math.min(rawMs, 1000)); if (G.frameDt.length > 300) G.frameDt.shift();
    if (G.onFrame) G.onFrame(rawMs);
  }
  let last = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    const t = ts / 1000;
    let dt = t - last; last = t;
    const rawMs = Math.max(0, dt * 1000);
    if (G.capture) return;
    if (dt > 0.1) dt = 0.1; if (dt < 0) dt = 0;
    tick(dt * G.timeScale, rawMs);
    G.watchPerf(rawMs);
  }
  G.start = function () { requestAnimationFrame((t) => { last = t / 1000; requestAnimationFrame(loop); }); };
  // capture tools: advance n frames of dt seconds each (deterministic), rendering every frame
  G.stepFrames = function (n, dt, render) { dt = dt || 1 / 60; for (let i = 0; i < n; i++) tick(dt, dt * 1000, render === false || (render === 'last' && i < n - 1)); };
  // the composited frame (3D + 2D) as a JPEG data URL, at the 2D canvas resolution (or w x h)
  G.grab = function (q, w, h) {
    const W = w || canvas.width, H = h || canvas.height;
    const [c, x] = G.makeCanvas(W, H);
    x.drawImage(glc, 0, 0, W, H);
    x.drawImage(canvas, 0, 0, W, H);
    return c.toDataURL('image/jpeg', q || 0.85);
  };
})();
