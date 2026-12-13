'use strict';
/* BENCH — the performance test for a real device: open  ?scene=bench  and leave it alone for about a minute.
   It plays the robot's jump on the flying hill and answers three questions the frame counter cannot:
   1. what a frame really costs (drawn, then gl.readPixels of one pixel, which waits for the GPU: the time is true
      even when the screen is locked to 60 Hz), at three moments of the jump and on every quality step;
   2. what each part of the picture costs (the same frame without the sky, the snow, the beams ..., and at lower
      resolutions; a second page load repeats the base with multisampling flipped);
   3. how the frames really arrive when the game runs normally, with and without the 2D layer being repainted.
   The result is shown as text and sent, line by line, to the server the page came from (bench-report?...: a plain
   file server answers 404 and writes the line in its log, which is all that is needed). Nothing is saved. */
(function () {
  const G = window.G;
  const B = (G.bench = { lines: [], out: null, busy: false });
  // (&fast=1: for trying the test itself where no frames are shown, a hidden tab: timers instead of the screen)
  const FAST = /[?&]fast=1/.test(location.search);
  const raf = () => new Promise((r) => (FAST ? setTimeout(r, 4) : requestAnimationFrame(r)));
  const KEY = 'l5bench';
  const MOMENTS = [
    ['inrun', () => G.scene.J.phase === 'inrun', 150],
    ['air', () => G.scene.J.phase === 'air', 90],
    ['landed', () => G.scene.J.phase === 'landed', 40],
  ];
  const PARTS = ['sky', 'aurora', 'far', 'world', 'snow', 'crowd', 'beams', 'glows', 'snowfall'];
  const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);

  function show(status) {
    if (!B.out) {
      const d = (B.out = document.createElement('pre'));
      d.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;margin:0;padding:14px 16px;z-index:50;overflow:auto;white-space:pre-wrap;font:13px/1.4 ui-monospace,Menlo,Consolas,monospace;color:#dfe8ff;background:rgba(4,8,20,0.82);user-select:text;-webkit-user-select:text;';
      document.body.appendChild(d);
    }
    B.out.textContent = 'FROSTLEKENE - ytelsestest\n' + (status ? status + '\n' : '') + '\n' + B.lines.join('\n');
  }
  function line(s) { B.lines.push(s); show(B.status); }
  function say(s) { B.status = s; show(s); }

  function setQ(q) { G.settings.quality = q; G.applyQuality(true); }
  function startJump() { G.setScene('jump', { mode: 'demo', hill: 'fly', skill: 'expert', seed: 5, num: 7 }); }
  // simulate without drawing until the moment, then a little further
  function forward(until, extra) {
    let n = 0;
    while (!until() && n < 6000) { G.stepFrames(4, 1 / 60, false); n += 4; }
    G.stepFrames(extra, 1 / 60, false);
  }
  const px = new Uint8Array(4);
  // the time of a frame, GPU included: draw the 3D view as it stands, then wait for it with a one-pixel read
  async function gpuMs(n) {
    const gl = G.gl3d.gl;
    let sum = 0, cnt = 0;
    for (let i = 0; i < n + 3; i++) {
      await raf();
      const t0 = performance.now();
      G.scene.render3d(0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const ms = performance.now() - t0;
      if (i >= 3) { sum += ms; cnt++; }
    }
    return sum / cnt;
  }
  async function gpuStep(q, detail) {
    setQ(q);
    startJump();
    const size = G.glCanvas.width + 'x' + G.glCanvas.height;
    const base = [];
    for (const [name, until, extra] of MOMENTS) {
      say('Maaler ' + q.toUpperCase() + ' - ' + name + ' ...');
      forward(until, extra);
      const b = await gpuMs(detail ? 30 : 24);
      base.push(name + ' ' + f1(b));
      if (!detail) continue;
      // what each part costs: the frame without it
      const cost = [];
      for (const k of PARTS) { G.R.skip = { [k]: 1 }; cost.push(k + ' ' + f1(b - await gpuMs(14))); }
      G.R.skip = null;
      const rt = G.R.shadowRT; G.R.shadowRT = null; cost.push('shadow ' + f1(b - await gpuMs(14))); G.R.shadowRT = rt;
      line('  koster ' + name + ': ' + cost.join(' | '));
      // the same frame with fewer pixels
      const res = [];
      for (const m of [1.0e6, 0.66e6, 0.3e6]) { G.MAX_PX = m; G.resize(true); res.push(G.glCanvas.width + 'x' + G.glCanvas.height + ' ' + f1(await gpuMs(14))); }
      G.MAX_PX = null; G.resize(true);
      line('  piksler ' + name + ': ' + res.join(' | '));
    }
    line('gpu ' + q.toUpperCase() + ' ' + size + ': ' + base.join(' | ') + ' ms');
  }
  // the game as it runs: the frame intervals of a whole jump (the gate is skipped), per phase
  async function realRun(q, no2d) {
    say('Spiller et hopp (' + q.toUpperCase() + (no2d ? ', uten 2D-lag' : '') + ') ...');
    setQ(q);
    startJump();
    forward(() => G.scene.J.phase === 'inrun', 0);
    const rec = { inrun: [], air: [], landed: [] };
    let hud = 0, hudN = 0;
    const S = G.scene, render = S.render;
    S.render = function (c) { const t0 = performance.now(); render.call(this, c); hud += performance.now() - t0; hudN++; };
    G.no2d = !!no2d;
    // (jerks: single frames over 30 ms, with where in the phase they came - a first-time cost shows up at its start)
    let skip = 20, done = false, last = '', since = 0;
    const jerks = [];
    G.onFrame = (ms) => {
      if (skip-- > 0) return;
      const ph = G.scene.J.phase;
      if (ph !== last) { last = ph; since = 0; }
      since += ms;
      if (rec[ph]) { rec[ph].push(ms); if (ms > 30 && jerks.length < 10) jerks.push(ph + '@' + f1(since / 1000) + 's ' + Math.round(ms)); }
      if (ph === 'done' || ph === 'fall' || G.scene.state !== 'live') done = true;
    };
    if (!FAST) G.capture = null;
    const t0 = performance.now();
    while (!done && performance.now() - t0 < 40000) { await raf(); if (FAST) G.stepFrames(1, 1 / 60, true); }
    G.capture = { manual: true };
    G.onFrame = null; G.no2d = false; S.render = render;
    const parts = [];
    for (const k in rec) {
      const a = rec[k].slice().sort((x, y) => x - y);
      if (!a.length) continue;
      const avg = a.reduce((x, y) => x + y, 0) / a.length;
      parts.push(k + ' snitt ' + f1(avg) + ' p95 ' + f1(a[Math.floor(a.length * 0.95)]) + ' maks ' + f1(a[a.length - 1]) + ' over20ms ' + Math.round(100 * a.filter((v) => v > 20).length / a.length) + '% (' + a.length + ')');
    }
    line('ekte ' + q.toUpperCase() + (no2d ? ' uten 2D' : ' med 2D') + ': ' + parts.join(' | ') + (hudN ? ' | 2D-js ' + f1(hud / hudN) : ''));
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
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); sessionStorage.removeItem(KEY); } catch (e) { saved = null; }
    try {
      if (saved && saved.lines) {
        // second page: only the base, with multisampling the other way
        B.lines = saved.lines;
        line('kantutjevning ' + (aa ? 'PAA' : 'AV') + ' (snudd):');
        await gpuStep('medium', false);
      } else {
        let ren = '';
        try { const e = gl.getExtension('WEBGL_debug_renderer_info'); ren = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { ren = '?'; }
        line('nettleser: ' + navigator.userAgent);
        line('skjerm ' + G.W + 'x' + G.H + ' dpr ' + (window.devicePixelRatio || 1) + ' | grafikk: ' + ren + ' | kantutjevning ' + (aa ? 'PAA' : 'AV') + ' | start ' + G.QSTEPS[G.autoStart()].id);
        await gpuStep('medium', true);
        await gpuStep('low', false);
        await gpuStep('high', false);
        await realRun('medium', false);
        await realRun('medium', true);
        try {
          sessionStorage.setItem(KEY, JSON.stringify({ lines: B.lines }));
          say('Laster paa nytt for siste maaling ...');
          location.replace(location.pathname + '?scene=bench&aa=' + (aa ? 0 : 1) + (FAST ? '&fast=1' : ''));
          return;
        } catch (e) { line('(siste maaling hoppet over)'); }
      }
    } catch (e) { line('FEIL: ' + (e && e.message || e)); }
    G.settings.quality = orig;
    say('Sender resultatet ...');
    await report();
    say('FERDIG. Resultatet er sendt til PC-en - du kan lukke siden.');
  };

  G.scenes.bench = {
    enter() { say('Starter ... (la brettet ligge; trykk paa skjermen hvis den dimmes)'); setTimeout(() => B.run(), 300); },
    update() {}, render3d() {}, render() {},
  };
})();
