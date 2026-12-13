'use strict';
/* BENCH — the performance test for a real device: open  ?scene=bench , hold the device as when playing, tap once and
   leave it alone for a minute and a half. It plays the robot's jump on the flying hill and measures:
   1. what a frame costs with the GPU included, two ways: "sync" (draw, then gl.readPixels of one pixel, which waits
      for the GPU: one frame's way through the whole pipeline) and "burst" (ten frames drawn back to back, then one
      wait: what the GPU manages per frame when the stages overlap, as they do in the running game) - at three
      moments of the jump and at six pixel budgets;
   2. what each part of the picture costs (the same frame without the sky, the snow, the beams ...; base and variant
      are interleaved, so that a GPU changing its clock speed under way does not colour the answer);
   3. how the frames arrive when the game runs normally: the intervals of a whole jump on the device's own starting
      quality, then six seconds on HIGH with a sampled wait. If the intervals stay perfect while the GPU cannot
      possibly keep up, the browser hides the load from requestAnimationFrame and the AUTO quality is blind there;
   4. a second page load repeats a short version with multisampling flipped (?aa=0|1).
   The result is shown as text and sent, line by line, to the server the page came from (bench-report?i=..&t=..:
   a plain file server answers 404 and writes the line in its log). Nothing is saved.
   &fast=1 drives it by timers where no frames are shown (a hidden tab), for trying the test itself. */
(function () {
  const G = window.G;
  const B = (G.bench = { lines: [], out: null, busy: false, status: '' });
  const FAST = /[?&]fast=1/.test(location.search);
  const raf = () => new Promise((r) => (FAST ? setTimeout(r, 4) : requestAnimationFrame(r)));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const KEY = 'l5bench';
  const MOMENTS = [
    ['inrun', () => G.scene.J.phase === 'inrun', 150],
    ['air', () => G.scene.J.phase === 'air', 90],
    ['landed', () => G.scene.J.phase === 'landed', 40],
  ];
  const PARTS = ['sky', 'aurora', 'far', 'world', 'snow', 'crowd', 'beams', 'glows', 'snowfall', 'shadow'];
  const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  // (the mean without the slowest tenth: a single hitch does not count)
  const trim = (a) => { const s = a.slice().sort((x, y) => x - y), n = Math.max(1, s.length - Math.ceil(s.length * 0.1)); let t = 0; for (let i = 0; i < n; i++) t += s[i]; return t / n; };

  function show() {
    if (!B.out) {
      const d = (B.out = document.createElement('pre'));
      d.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;margin:0;padding:14px 16px;z-index:50;overflow:auto;white-space:pre-wrap;font:13px/1.4 ui-monospace,Menlo,Consolas,monospace;color:#dfe8ff;background:rgba(4,8,20,0.82);user-select:text;-webkit-user-select:text;';
      document.body.appendChild(d);
    }
    B.out.textContent = 'FROSTLEKENE - ytelsestest\n' + (B.status ? B.status + '\n' : '') + '\n' + B.lines.join('\n');
  }
  function line(s) { B.lines.push(s); show(); }
  function say(s) { B.status = s; show(); }

  const startId = () => ['high', 'medium'][G.autoStart()];
  function setQ(q) { G.settings.quality = q; G.applyQuality(true); }
  function startJump() { G.setScene('jump', { mode: 'demo', hill: 'fly', skill: 'expert', seed: 5, num: 7 }); }
  // simulate without drawing until the moment, then a little further
  function forward(until, extra) {
    let n = 0;
    while (!until() && n < 6000) { G.stepFrames(4, 1 / 60, false); n += 4; }
    G.stepFrames(extra, 1 / 60, false);
  }
  const px = new Uint8Array(4);
  function wait() { const gl = G.gl3d.gl; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  // sync: the 3D view as it stands, drawn and waited for, once per screen frame
  async function sync(n, warm) {
    const a = [];
    for (let i = 0; i < n + warm; i++) {
      await raf();
      const t0 = performance.now();
      G.scene.render3d(0);
      wait();
      if (i >= warm) a.push(performance.now() - t0);
    }
    return trim(a);
  }
  // burst: k frames back to back, one wait at the end; the middle one of three tries
  async function burst(k) {
    const gl = G.gl3d.gl, a = [];
    for (let r = 0; r < 3; r++) {
      await raf();
      wait();
      const t0 = performance.now();
      for (let i = 0; i < k; i++) { G.scene.render3d(0); gl.flush(); }
      wait();
      a.push((performance.now() - t0) / k);
    }
    a.sort((x, y) => x - y);
    return a[1];
  }
  const size = () => G.glCanvas.width + 'x' + G.glCanvas.height;
  const both = async () => f1(await sync(20, 6)) + '/' + f1(await burst(10));
  // the same frame at other pixel budgets (the step's own cap on pixels per CSS pixel is lifted meanwhile)
  async function sweep(list) {
    const q = G.q(), d0 = q.dpr, out = [];
    q.dpr = 4;
    try {
      for (const mp of list) { G.MAX_PX = mp * 1e6; G.resize(true); out.push(size() + ' ' + await both()); }
    } finally { q.dpr = d0; G.MAX_PX = null; G.resize(true); }
    return out;
  }
  // what each part costs: base, without, base, without - and the difference
  async function parts(name) {
    const rt = G.R.shadowRT, cost = [];
    for (const k of PARTS) {
      const off = (on) => { if (k === 'shadow') G.R.shadowRT = on ? null : rt; else G.R.skip = on ? { [k]: 1 } : null; };
      let b = 0, v = 0;
      try {
        for (let r = 0; r < 2; r++) { b += await sync(6, 2); off(true); v += await sync(6, 2); off(false); }
      } finally { off(false); }
      cost.push(k + ' ' + f1((b - v) / 2));
    }
    line('  deler ' + name + ': ' + cost.join(' | '));
  }
  // the game as it runs: the frame intervals (the gate is skipped), per phase; probe = a wait on every 30th frame
  async function live(q, secs, probe) {
    say('Spiller ' + (secs < 10 ? secs + ' sekunder' : 'et hopp') + ' på ' + q.toUpperCase() + ' ...');
    setQ(q);
    startJump();
    forward(() => G.scene.J.phase === 'inrun', 0);
    const rec = { inrun: [], air: [], landed: [] }, jerks = [], pr = [];
    let js = 0, jsMax = 0, n = 0, skip = 20, done = false, last = '', since = 0;
    G.onFrame = (ms) => {
      if (skip-- > 0) return;
      const ph = G.scene.J.phase;
      if (ph !== last) { last = ph; since = 0; }
      since += ms; n++;
      const j = G.frameMs[G.frameMs.length - 1] || 0;
      js += j; if (j > jsMax) jsMax = j;
      if (rec[ph]) { rec[ph].push(ms); if (ms > 30 && jerks.length < 12) jerks.push(ph + '@' + f1(since / 1000) + 's ' + Math.round(ms)); }
      if (probe && n % 30 === 0) { const t0 = performance.now(); wait(); pr.push(performance.now() - t0); }
      if (ph === 'done' || ph === 'fall' || G.scene.state !== 'live') done = true;
    };
    if (!FAST) G.capture = null;
    const t0 = performance.now();
    while (!done && performance.now() - t0 < secs * 1000) { await raf(); if (FAST) G.stepFrames(1, 1 / 60, true); }
    // (what is still waiting in the pipeline when the run stops)
    const tq = performance.now(); wait(); const queue = performance.now() - tq;
    G.capture = { manual: true };
    G.onFrame = null;
    const out = [];
    for (const k in rec) {
      const a = rec[k].slice().sort((x, y) => x - y);
      if (!a.length) continue;
      const avg = a.reduce((x, y) => x + y, 0) / a.length;
      out.push(k + ' snitt ' + f1(avg) + ' p95 ' + f1(a[Math.floor(a.length * 0.95)]) + ' maks ' + f1(a[a.length - 1]) + ' over20ms ' + Math.round(100 * a.filter((v) => v > 20).length / a.length) + '% (' + a.length + ')');
    }
    line('fart ' + q.toUpperCase() + ' ' + size() + ': ' + out.join(' | ') + ' | js ' + f1(js / Math.max(1, n)) + ' maks ' + f1(jsMax) + ' | kø ' + f1(queue)
      + (pr.length ? ' | vent snitt ' + f1(pr.reduce((x, y) => x + y, 0) / pr.length) + ' maks ' + f1(Math.max.apply(null, pr)) + ' (' + pr.length + ')' : ''));
    if (jerks.length) line('  rykk: ' + jerks.join(', '));
  }
  async function report() {
    for (let i = 0; i < B.lines.length; i++) {
      try { await fetch('bench-report?i=' + i + '&t=' + encodeURIComponent(B.lines[i]), { cache: 'no-store' }); } catch (e) { /* the text on the screen is the fallback */ }
    }
  }
  B.run = async function () {
    if (B.busy) return;
    B.busy = true;
    const orig = G.settings.quality;
    const gl = G.gl3d.gl;
    const aa = !!(gl.getContextAttributes() || {}).antialias;
    G.capture = { manual: true };
    let saved = null, again = false;
    try { saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); sessionStorage.removeItem(KEY); } catch (e) { saved = null; }
    try {
      if (saved && saved.lines) {
        // second page: the short version, with multisampling the other way
        B.lines = saved.lines;
        line('kantutjevning ' + (aa ? 'PÅ' : 'AV') + ' (snudd), ' + G.W + 'x' + G.H + ':');
        say('Måler med kantutjevning ' + (aa ? 'på' : 'av') + ' ...');
        setQ(startId());
        startJump();
        forward(MOMENTS[1][1], MOMENTS[1][2]);
        await sync(50, 0);
        line('  air ' + size() + ' ' + await both() + ' | piksler: ' + (await sweep([1.0, 1.7, 2.6])).join(' | '));
        await live('high', 6, true);
      } else {
        let ren = '';
        try { const e = gl.getExtension('WEBGL_debug_renderer_info'); ren = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { ren = '?'; }
        line('v2 | nettleser: ' + navigator.userAgent);
        line('skjerm ' + G.W + 'x' + G.H + (G.portrait ? ' stående' : ' liggende') + ' dpr ' + +(window.devicePixelRatio || 1).toFixed(2) + ' | fullskjerm ' + (G.isFullscreen() ? 'ja' : 'nei') + ' | lyd ' + (G.audio.ok() ? 'ja' : 'nei')
          + ' | grafikk: ' + ren + ' | kantutjevning ' + (aa ? 'PÅ' : 'AV') + ' | start ' + G.QSTEPS[G.autoStart()].id);
        setQ(startId());
        startJump();
        line('tall: sync/burst i ms per bilde, ' + startId().toUpperCase() + ' ' + size());
        let first = true, lastSync = 0;
        for (const [name, until, extra] of MOMENTS) {
          say('Måler ' + name + ' ...');
          forward(until, extra);
          if (first) { await sync(50, 0); first = false; }   // let the GPU find its speed
          line(name + ' ' + await both());
          if (name === 'air') line('  piksler air: ' + (await sweep([0.66, 1.0, 1.35, 1.7, 2.2, 2.6])).join(' | '));
          await parts(name);
          lastSync = await sync(20, 4);
        }
        line('kontroll landed til slutt: ' + f1(lastSync));
        await live(startId(), 40, false);
        await live('high', 6, true);
        try {
          sessionStorage.setItem(KEY, JSON.stringify({ lines: B.lines }));
          G.settings.quality = orig;
          say('Laster på nytt for siste måling ...');
          again = true;
          location.replace(location.pathname + '?scene=bench&aa=' + (aa ? 0 : 1) + (FAST ? '&fast=1' : ''));
        } catch (e) { line('(siste måling hoppet over)'); }
      }
    } catch (e) { line('FEIL: ' + (e && e.message || e)); }
    G.settings.quality = orig;
    if (again) return;
    line('SLUTT');
    say('Sender resultatet ...');
    await report();
    say('FERDIG. Resultatet er sendt til PC-en - du kan lukke siden.');
  };

  G.scenes.bench = {
    enter() {
      let has = false;
      try { has = !!sessionStorage.getItem(KEY); } catch (e) { has = false; }
      if (FAST || has) { say('Starter ...'); setTimeout(() => B.run(), 300); return; }
      // a tap starts it: only a touch may open full screen and the sound, and the game is played with both
      say('Hold enheten slik du gjør når du spiller, og TRYKK PÅ SKJERMEN for å starte.\nSå går testen av seg selv i halvannet minutt.');
      let started = false;
      const go = async (e) => {
        if (started) return;
        started = true;
        try { if (e) { G.audio.unlock(); if (e.pointerType === 'touch' && G.settings.fullscreen && !G.isStandalone() && !G.isFullscreen()) G.goFullscreen(); } } catch (err) { /* ignore */ }
        say('Starter ...');
        await sleep(900);
        G.resize(true);
        B.run();
      };
      B.out.addEventListener('pointerdown', go);
      setTimeout(() => go(null), 25000);
    },
    update() {}, render3d() {}, render() {},
  };
})();
