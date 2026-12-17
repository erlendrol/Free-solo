'use strict';
/* FX — what only the eye sees (never part of the night itself, so it is thinned on slow devices): snow puffs,
   sparks and fireworks, smoke, porridge steam, rings on the ground, falling stars from the bells, the words that pop
   up (+12, PFF!, NAM!) and the shaking of the screen. Positions in tiles; `h` is height above the ground in tiles. */
(function () {
  const G = window.G;
  const F = (G.fx = { parts: [], words: [], rings: [], beams: [], shake: 0, flash: 0, flashCol: '255,255,255' });
  const MAX = 900;
  const q = () => (G.q ? G.q().parts : 1);
  F.reset = function () { F.parts.length = 0; F.words.length = 0; F.rings.length = 0; F.beams.length = 0; F.shake = 0; F.flash = 0; };
  // a particle: x, y (ground), h (height), vx, vy, vh, life, s (size in tiles), c (colour), g (gravity on h), glow
  F.add = function (p) {
    if (F.parts.length >= MAX * q()) F.parts.shift();
    p.t = 0; p.h = p.h || 0; p.vh = p.vh || 0; p.g = p.g == null ? 9 : p.g; p.drag = p.drag == null ? 1.5 : p.drag; p.s = p.s || 0.06;
    F.parts.push(p);
    return p;
  };
  const R = Math.random;
  F.puff = function (x, y, h, n, col, sp, size) {
    n = Math.max(1, Math.round(n * q()));
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, v = (sp || 1) * (0.3 + R());
      F.add({ x, y, h: h || 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, vh: R() * v * 0.6, life: 0.45 + R() * 0.5, s: (size || 0.09) * (0.6 + R() * 0.8), c: col || 'rgba(240,246,255,0.85)', g: -0.4, drag: 3.5, soft: true });
    }
  };
  F.snowburst = function (x, y, h, n, k) {
    n = Math.max(1, Math.round(n * q()));
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, v = (k || 1) * (0.6 + R() * 1.6);
      F.add({ x, y, h: h || 0.2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.55, vh: 1 + R() * 2.2, life: 0.5 + R() * 0.4, s: 0.035 + R() * 0.04, c: R() < 0.5 ? '#ffffff' : '#dceaff', g: 9, drag: 1.6 });
    }
  };
  F.sparks = function (x, y, h, n, cols, sp, life) {
    n = Math.max(1, Math.round(n * q()));
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, v = (sp || 2.4) * (0.5 + R() * 0.7);
      F.add({ x, y, h: h || 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vh: (R() - 0.3) * v, life: (life || 1) * (0.6 + R() * 0.6), s: 0.035 + R() * 0.025, c: cols[i % cols.length], g: 2, drag: 1.8, glow: true });
    }
  };
  F.smoke = function (x, y, h, col) { F.add({ x: x + (R() - 0.5) * 0.1, y, h, vx: 0.15 + R() * 0.15, vy: 0, vh: 0.5 + R() * 0.3, life: 1.6 + R() * 0.8, s: 0.08 + R() * 0.05, c: col || 'rgba(200,210,230,0.5)', g: -0.1, drag: 0.6, soft: true, grow: 1.4 }); };
  F.ring = function (x, y, r, col, life, w) { F.rings.push({ x, y, r, t: 0, life: life || 0.5, col: col || 'rgba(255,255,255,0.8)', w: w || 0.06 }); };
  F.beam = function (x, y, r) { F.beams.push({ x, y, r, t: 0, life: 1.4 }); };
  F.word = function (x, y, text, col, size, life) { F.words.push({ x, y, h: 0.9, text, col: col || '#ffffff', size: size || 1, t: 0, life: life || 1.2 }); };
  F.kick = function (amount) { F.shake = Math.min(0.35, F.shake + amount); };
  F.blink = function (a, col) { F.flash = Math.max(F.flash, a); F.flashCol = col || '255,255,255'; };

  F.update = function (dt) {
    for (let i = F.parts.length - 1; i >= 0; i--) {
      const p = F.parts[i];
      p.t += dt;
      if (p.t >= p.life) { F.parts.splice(i, 1); continue; }
      p.vh -= p.g * dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k; if (p.g < 1) p.vh *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt;
      if (p.h < 0) { p.h = 0; p.vh = 0; p.vx *= 0.5; p.vy *= 0.5; }
    }
    for (let i = F.rings.length - 1; i >= 0; i--) { const r = F.rings[i]; r.t += dt; if (r.t > r.life) F.rings.splice(i, 1); }
    for (let i = F.beams.length - 1; i >= 0; i--) { const b = F.beams[i]; b.t += dt; if (b.t > b.life) F.beams.splice(i, 1); }
    for (let i = F.words.length - 1; i >= 0; i--) { const w = F.words[i]; w.t += dt; w.h += dt * 0.9 * Math.exp(-w.t * 2); if (w.t > w.life) F.words.splice(i, 1); }
    F.shake *= Math.exp(-8 * dt); if (F.shake < 0.004) F.shake = 0;
    F.flash = Math.max(0, F.flash - dt * 2.2);
  };
  // the view gives P(x, y) -> screen and z = pixels per tile
  F.drawGround = function (ctx, V) {
    for (const r of F.rings) {
      const k = r.t / r.life, [sx, sy] = V.P(r.x, r.y), rad = r.r * (0.25 + 0.75 * Math.sqrt(k)) * V.z;
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = r.col; ctx.lineWidth = Math.max(1, r.w * V.z * (1 - k * 0.6));
      ctx.beginPath(); ctx.ellipse(sx, sy, rad, rad * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  F.draw = function (ctx, V) {
    let glow = false;
    const z = V.z;
    for (const p of F.parts) {
      const a = 1 - p.t / p.life;
      if (!!p.glow !== glow) { glow = !!p.glow; ctx.globalCompositeOperation = glow ? 'lighter' : 'source-over'; }
      const [sx, sy] = V.P(p.x, p.y - p.h);
      const s = (p.grow ? p.s * (1 + p.t * p.grow) : p.soft ? p.s * (1 + p.t * 1.2) : p.s) * z;
      ctx.globalAlpha = p.soft ? a * 0.6 : Math.min(1, a * 1.8);
      ctx.fillStyle = p.c;
      if (p.soft) { ctx.beginPath(); ctx.arc(sx, sy, s, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(sx - s / 2, sy - s / 2, s, s);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  };
  // the sunbeams (after the darkness: they are light)
  F.drawBeams = function (ctx, V) {
    for (const b of F.beams) {
      const k = b.t / b.life, [sx, sy] = V.P(b.x, b.y), r = b.r * V.z, a = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(sx, sy - V.z * 7, sx, sy);
      g.addColorStop(0, 'rgba(255,240,180,0)'); g.addColorStop(0.6, `rgba(255,236,170,${0.35 * a})`); g.addColorStop(1, `rgba(255,250,220,${0.7 * a})`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(sx - r * 0.5, sy - V.z * 7); ctx.lineTo(sx + r * 0.5, sy - V.z * 7); ctx.lineTo(sx + r, sy); ctx.ellipse(sx, sy, r, r * 0.55, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = a; ctx.drawImage(G.art.glow('rgba(255,244,200,0.9)'), sx - r * 1.4, sy - r * 0.9, r * 2.8, r * 1.8);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  };
  F.drawWords = function (ctx, V) {
    for (const w of F.words) {
      const a = w.t < 0.12 ? w.t / 0.12 : Math.min(1, (w.life - w.t) / 0.35);
      const [sx, sy] = V.P(w.x, w.y - w.h);
      const pop = 1 + Math.max(0, 0.25 - w.t) * 1.6;
      G.ui.text(ctx, w.text, sx, sy, { size: Math.max(11, V.z * 0.34) * w.size * pop, weight: 900, align: 'center', color: w.col, alpha: Math.max(0, a), sd: 1.2 });
    }
  };
})();
