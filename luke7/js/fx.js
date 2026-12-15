'use strict';
/* FX — what only the eye sees (never part of the battle itself, so it can be skipped or thinned on slow devices):
   snow sprayed out of craters in the colours of what was hit, puffs, sparks and fireworks, splashes, smoke from
   chimneys, shock rings, the shaking of the screen and the words that pop up (SPLAT!, PLASK!, -32). */
(function () {
  const G = window.G;
  const F = (G.fx = { parts: [], words: [], rings: [], shake: 0, flash: 0 });
  const MAX = 1400;
  F.reset = function () { F.parts.length = 0; F.words.length = 0; F.rings.length = 0; F.shake = 0; F.flash = 0; };
  const q = () => (G.q ? G.q().parts : 1);
  // one particle: world position, velocity, life, size, colour (css string), gravity, drag, glow
  F.add = function (p) {
    if (F.parts.length >= MAX * q()) F.parts.shift();
    p.t = 0; p.g = p.g == null ? 300 : p.g; p.drag = p.drag == null ? 1.2 : p.drag; p.s = p.s || 1.6;
    F.parts.push(p);
    return p;
  };
  const css = (v) => 'rgb(' + (v & 255) + ',' + ((v >> 8) & 255) + ',' + ((v >> 16) & 255) + ')';
  // what flew out of a crater: its own cells, thrown outwards
  F.spray = function (x, y, samples, power, rng) {
    const n = samples.length / 4, keep = Math.max(1, Math.round(n * q()));
    const step = Math.max(1, Math.floor(n / keep));
    for (let i = 0; i < n; i += step) {
      const sx = samples[i * 4], sy = samples[i * 4 + 1], col = samples[i * 4 + 2];
      let dx = sx - x, dy = sy - y - 4;
      const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const sp = power * (0.4 + Math.random() * 0.8);
      F.add({ x: sx, y: sy, vx: dx * sp + (Math.random() - 0.5) * 40, vy: dy * sp - power * 0.5 * Math.random(), life: 0.8 + Math.random() * 1.1, s: 1.2 + Math.random() * 2.4, c: css(col), g: 380, drag: 1.4, land: true });
    }
  };
  F.puff = function (x, y, n, col, sp, size) {
    n = Math.max(1, Math.round(n * q()));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (sp || 60) * (0.3 + Math.random());
      F.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0.5 + Math.random() * 0.7, s: (size || 3) * (0.6 + Math.random() * 0.8), c: col || 'rgba(240,246,255,0.8)', g: -10, drag: 3, soft: true });
    }
  };
  F.sparks = function (x, y, n, cols, sp, life) {
    n = Math.max(1, Math.round(n * q()));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (sp || 160) * (0.5 + Math.random() * 0.7);
      F.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: (life || 1.1) * (0.6 + Math.random() * 0.6), s: 1.3 + Math.random(), c: cols[i % cols.length], g: 90, drag: 1.8, glow: true });
    }
  };
  F.splash = function (x, y, big) {
    const n = Math.round((big ? 46 : 22) * q());
    for (let i = 0; i < n; i++) {
      const v = (big ? 260 : 170) * (0.4 + Math.random() * 0.8);
      F.add({ x: x + (Math.random() - 0.5) * 10, y, vx: (Math.random() - 0.5) * v * 0.6, vy: -v, life: 0.9, s: 1.4 + Math.random() * 1.6, c: Math.random() < 0.5 ? 'rgba(200,230,255,0.9)' : 'rgba(120,170,230,0.85)', g: 520, drag: 0.6, water: true });
    }
    F.ring(x, y, big ? 40 : 22, 'rgba(200,230,255,0.7)', true);
  };
  F.ring = function (x, y, r, col, flat) { F.rings.push({ x, y, r, t: 0, col: col || 'rgba(255,255,255,0.8)', flat: !!flat }); };
  F.word = function (x, y, text, col, size, life) {
    F.words.push({ x, y, text, col: col || '#ffffff', size: size || 1, t: 0, life: life || 1.4, vy: -26 });
  };
  F.kick = function (amount) { F.shake = Math.min(14, F.shake + amount); };

  F.update = function (dt, T) {
    for (let i = F.parts.length - 1; i >= 0; i--) {
      const p = F.parts[i];
      p.t += dt;
      if (p.t >= p.life) { F.parts.splice(i, 1); continue; }
      if (p.stuck) continue;
      p.vy += p.g * dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k;
      const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
      if (p.land && T && T.at(nx, ny)) { p.stuck = true; p.life = Math.min(p.life, p.t + 0.35); continue; }
      if (p.water && T && ny > T.water + 2 && p.vy > 0) { F.parts.splice(i, 1); continue; }
      p.x = nx; p.y = ny;
    }
    for (let i = F.rings.length - 1; i >= 0; i--) { const r = F.rings[i]; r.t += dt; if (r.t > 0.45) F.rings.splice(i, 1); }
    for (let i = F.words.length - 1; i >= 0; i--) { const w = F.words[i]; w.t += dt; w.y += w.vy * dt; w.vy *= Math.exp(-2.2 * dt); if (w.t > w.life) F.words.splice(i, 1); }
    F.shake *= Math.exp(-7 * dt); if (F.shake < 0.05) F.shake = 0;
    F.flash = Math.max(0, F.flash - dt * 3);
  };
  // in world space (the view has set the transform)
  F.draw = function (ctx) {
    let glow = false;
    for (const p of F.parts) {
      const a = 1 - p.t / p.life;
      if (p.glow !== glow) { glow = p.glow; ctx.globalCompositeOperation = glow ? 'lighter' : 'source-over'; }
      ctx.globalAlpha = p.soft ? a * 0.55 : Math.min(1, a * 1.6);
      ctx.fillStyle = p.c;
      const s = p.soft ? p.s * (1 + p.t * 1.5) : p.s;
      if (p.soft) { ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const r of F.rings) {
      const k = r.t / 0.45;
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = r.col; ctx.lineWidth = 2.2 * (1 - k) + 0.4;
      ctx.beginPath();
      if (r.flat) ctx.ellipse(r.x, r.y, r.r * (0.3 + k), r.r * 0.18 * (0.3 + k), 0, 0, Math.PI * 2);
      else ctx.arc(r.x, r.y, r.r * (0.35 + k * 0.9), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
})();
