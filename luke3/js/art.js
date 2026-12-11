'use strict';
/* Art: everything is painted procedurally with Canvas 2D into sprites at device resolution — glows, stars,
   presents, spruces (lit for the slope, tinted silhouettes for the background), rocks, logs, cabins, the
   tram, the moon, the far panorama of the city by the fjord, and one cached sprite per house. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;

  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return [c, c.getContext('2d')];
  }
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };

  // ---------- small helpers ----------
  function glow(size, stops) {
    const [c, x] = mk(size, size);
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [o, col] of stops) g.addColorStop(o, col);
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    return c;
  }
  function starPath(ctx, cx, cy, R, r, n, rot) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = rot + (i * Math.PI) / n, rad = i % 2 ? r : R;
      ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    }
    ctx.closePath();
  }
  G.starPath = starPath;

  function makeStar(px) {
    const [c, x] = mk(px, px);
    const cx = px / 2, R = px * 0.3;
    const g = x.createRadialGradient(cx, cx, 0, cx, cx, px / 2);
    g.addColorStop(0, 'rgba(255,220,120,0.55)'); g.addColorStop(0.45, 'rgba(255,190,80,0.16)'); g.addColorStop(1, 'rgba(255,180,60,0)');
    x.fillStyle = g; x.fillRect(0, 0, px, px);
    starPath(x, cx, cx, R, R * 0.45, 5, -Math.PI / 2);
    const sg = x.createLinearGradient(0, cx - R, 0, cx + R);
    sg.addColorStop(0, '#fff6c8'); sg.addColorStop(0.5, '#ffd34a'); sg.addColorStop(1, '#e69a18');
    x.fillStyle = sg; x.fill();
    x.lineWidth = px * 0.025; x.strokeStyle = 'rgba(140,70,0,0.6)'; x.stroke();
    starPath(x, cx - R * 0.08, cx - R * 0.1, R * 0.45, R * 0.2, 5, -Math.PI / 2);
    x.fillStyle = 'rgba(255,255,240,0.7)'; x.fill();
    return c;
  }

  const GIFT = [['#d8283a', '#ffd34a'], ['#2a8a4a', '#ffffff'], ['#2a5ad8', '#ffd34a'], ['#f2f2f2', '#d8283a'], ['#9a3ad0', '#7affd0']];
  function makePresent(px, i) {
    const [c, x] = mk(px, px);
    const [body, rib] = GIFT[i % GIFT.length];
    const s = px / 40;
    const g = x.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2);
    g.addColorStop(0, 'rgba(255,230,160,0.4)'); g.addColorStop(1, 'rgba(255,230,160,0)');
    x.fillStyle = g; x.fillRect(0, 0, px, px);
    x.save(); x.translate(px / 2, px / 2 + 3 * s);
    // box with shading
    const bg = x.createLinearGradient(-11 * s, 0, 11 * s, 0);
    bg.addColorStop(0, body); bg.addColorStop(1, shade(body, -0.35));
    rr(x, -11 * s, -8 * s, 22 * s, 18 * s, 2 * s); x.fillStyle = bg; x.fill();
    rr(x, -12.5 * s, -12 * s, 25 * s, 6 * s, 1.5 * s); x.fillStyle = shade(body, 0.12); x.fill();
    x.fillStyle = rib;
    x.fillRect(-2 * s, -12 * s, 4 * s, 22 * s);
    x.fillRect(-12.5 * s, -10 * s, 25 * s, 2.5 * s);
    // bow
    x.beginPath(); x.ellipse(-4.5 * s, -14.5 * s, 4.5 * s, 2.6 * s, -0.5, 0, TAU); x.ellipse(4.5 * s, -14.5 * s, 4.5 * s, 2.6 * s, 0.5, 0, TAU); x.fill();
    x.beginPath(); x.arc(0, -13 * s, 1.8 * s, 0, TAU); x.fillStyle = shade(rib, -0.2); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(-10 * s, -7 * s, 3 * s, 15 * s);
    x.restore();
    return c;
  }
  // lighten (+) or darken (-) a #rrggbb colour
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  G.shade = shade;

  // Norwegian spruce: drooping tiers with snow on each; lit = foreground colours, else a tinted silhouette
  function drawSpruce(x, cx, base, h, seed, o) {
    const r = G.RNG(seed);
    const tiers = 7 + Math.floor(r() * 3);
    const w = h * (0.36 + r() * 0.08);
    const trunkH = h * 0.06;
    const col = o.col, snow = o.snow, dark = o.dark;
    x.fillStyle = o.trunk || '#2a1c18';
    x.fillRect(cx - h * 0.025, base - trunkH - 2, h * 0.05, trunkH + 2);
    for (let i = 0; i < tiers; i++) {
      const t0 = i / tiers, t1 = (i + 1.35) / tiers;
      const yTop = base - trunkH - (h - trunkH) * (1 - t0) ;
      const yBot = base - trunkH - (h - trunkH) * (1 - Math.min(1, t1)) + h * 0.02;
      const hw = w * (0.12 + 0.88 * Math.min(1, t1)) * (0.92 + r() * 0.16);
      x.beginPath();
      x.moveTo(cx, yTop);
      x.quadraticCurveTo(cx + hw * 0.45, yTop + (yBot - yTop) * 0.5, cx + hw, yBot);
      // jagged lower edge
      const n = 5;
      for (let k = n; k >= -n; k--) {
        const px = cx + (hw * k) / n, py = yBot - (k % 2 ? 0 : (yBot - yTop) * 0.12) + Math.abs(k / n) * (yBot - yTop) * 0.05;
        x.lineTo(px, py);
      }
      x.quadraticCurveTo(cx - hw * 0.45, yTop + (yBot - yTop) * 0.5, cx, yTop);
      const g = x.createLinearGradient(cx - hw, 0, cx + hw, 0);
      g.addColorStop(0, dark); g.addColorStop(0.55, col); g.addColorStop(1, dark);
      x.fillStyle = g; x.fill();
      if (snow) {
        // snow lies on the upper side of each tier
        x.beginPath();
        const sy = yTop + (yBot - yTop) * 0.18;
        x.moveTo(cx, yTop + 1);
        x.quadraticCurveTo(cx + hw * 0.5, sy + (yBot - yTop) * 0.25, cx + hw * 0.92, yBot - (yBot - yTop) * 0.12);
        x.quadraticCurveTo(cx + hw * 0.55, sy + (yBot - yTop) * 0.42, cx + hw * 0.1, sy + (yBot - yTop) * 0.36);
        x.quadraticCurveTo(cx - hw * 0.4, sy + (yBot - yTop) * 0.46, cx - hw * 0.9, yBot - (yBot - yTop) * 0.1);
        x.quadraticCurveTo(cx - hw * 0.5, sy + (yBot - yTop) * 0.22, cx, yTop + 1);
        x.fillStyle = snow; x.fill();
      }
    }
  }

  function makeTree(hpx, seed, o) {
    const w = hpx * 0.62, [c, x] = mk(w, hpx);
    drawSpruce(x, w / 2, hpx, hpx * 0.98, seed, o);
    return c;
  }

  function makeRock(px, seed, log) {
    const r = G.RNG(seed);
    const w = px, h = log ? px * 0.42 : px * 0.8;
    const [c, x] = mk(w, h);
    if (log) {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#8a5a3a'); g.addColorStop(0.6, '#5a3622'); g.addColorStop(1, '#2e1a10');
      rr(x, w * 0.04, h * 0.25, w * 0.9, h * 0.7, h * 0.35); x.fillStyle = g; x.fill();
      x.strokeStyle = 'rgba(30,15,8,0.5)'; x.lineWidth = h * 0.03;
      for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(w * (0.12 + i * 0.16), h * 0.4); x.lineTo(w * (0.2 + i * 0.16), h * 0.85); x.stroke(); }
      x.beginPath(); x.ellipse(w * 0.92, h * 0.6, h * 0.16, h * 0.34, 0, 0, TAU); x.fillStyle = '#c89a6a'; x.fill();
      x.strokeStyle = '#7a5030'; x.lineWidth = h * 0.025; for (let k = 1; k < 3; k++) { x.beginPath(); x.ellipse(w * 0.92, h * 0.6, h * 0.05 * k, h * 0.11 * k, 0, 0, TAU); x.stroke(); }
      x.beginPath(); x.moveTo(w * 0.06, h * 0.36); x.quadraticCurveTo(w * 0.45, h * 0.0, w * 0.9, h * 0.32); x.quadraticCurveTo(w * 0.5, h * 0.32, w * 0.06, h * 0.42); x.fillStyle = '#f2f6ff'; x.fill();
      return c;
    }
    x.beginPath();
    const n = 9, pts = [];
    for (let i = 0; i <= n; i++) {
      const a = Math.PI + (i / n) * Math.PI;
      const rad = 0.5 + r() * 0.12;
      pts.push([w / 2 + Math.cos(a) * w * rad * 0.95, h - 2 + Math.sin(a) * h * (0.92 + r() * 0.06)]);
    }
    x.moveTo(pts[0][0], h);
    for (const p of pts) x.lineTo(p[0], Math.min(h, p[1]));
    x.lineTo(pts[n][0], h);
    x.closePath();
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#8a93a8'); g.addColorStop(0.5, '#565e74'); g.addColorStop(1, '#2a3042');
    x.fillStyle = g; x.fill();
    x.save(); x.clip();
    x.strokeStyle = 'rgba(20,24,36,0.35)'; x.lineWidth = w * 0.02;
    for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(w * r(), h * (0.3 + r() * 0.4)); x.lineTo(w * r(), h * (0.5 + r() * 0.5)); x.stroke(); }
    // snow cap
    x.beginPath(); x.moveTo(0, h * 0.35);
    x.quadraticCurveTo(w * 0.3, -h * 0.05, w * 0.55, h * 0.08); x.quadraticCurveTo(w * 0.85, h * 0.15, w, h * 0.45);
    x.lineTo(w, h * 0.38); x.quadraticCurveTo(w * 0.6, h * 0.32, w * 0.4, h * 0.36); x.quadraticCurveTo(w * 0.2, h * 0.42, 0, h * 0.5);
    x.closePath(); x.fillStyle = '#eef3ff'; x.fill();
    x.restore();
    return c;
  }

  // a little cabin silhouette with a lit window (background layers)
  function makeCabin(px, seed, tint) {
    const r = G.RNG(seed);
    const w = px, h = px * 0.75;
    const [c, x] = mk(w, h);
    const wall = tint.wall, roof = tint.roof;
    x.fillStyle = wall; x.fillRect(w * 0.12, h * 0.42, w * 0.76, h * 0.58);
    x.beginPath(); x.moveTo(w * 0.02, h * 0.46); x.lineTo(w * 0.5, h * 0.08); x.lineTo(w * 0.98, h * 0.46); x.closePath(); x.fillStyle = roof; x.fill();
    x.beginPath(); x.moveTo(w * 0.0, h * 0.47); x.lineTo(w * 0.5, h * 0.06); x.lineTo(w * 1.0, h * 0.47); x.lineTo(w * 0.94, h * 0.47); x.lineTo(w * 0.5, h * 0.14); x.lineTo(w * 0.06, h * 0.47); x.closePath();
    x.fillStyle = tint.snow; x.fill();
    x.fillStyle = tint.wall; x.fillRect(w * 0.66, h * 0.12, w * 0.08, h * 0.2);
    x.fillStyle = tint.snow; x.fillRect(w * 0.65, h * 0.1, w * 0.1, h * 0.04);
    const nw = 1 + Math.floor(r() * 2);
    for (let i = 0; i < nw; i++) {
      const wx = w * (0.24 + i * 0.32), wy = h * 0.58, ww = w * 0.16, wh = h * 0.18;
      const g = x.createRadialGradient(wx + ww / 2, wy + wh / 2, 0, wx + ww / 2, wy + wh / 2, ww * 1.4);
      g.addColorStop(0, 'rgba(255,200,110,0.55)'); g.addColorStop(1, 'rgba(255,200,110,0)');
      x.fillStyle = g; x.fillRect(wx - ww, wy - wh, ww * 3, wh * 3);
      x.fillStyle = '#ffcf7a'; x.fillRect(wx, wy, ww, wh);
      x.fillStyle = wall; x.fillRect(wx + ww * 0.45, wy, ww * 0.1, wh); x.fillRect(wx, wy + wh * 0.45, ww, wh * 0.1);
    }
    return c;
  }

  // the tram on its hillside line: two-tone body, warm windows, pantograph
  function makeTram(px) {
    const w = px, h = px * 0.3;
    const [c, x] = mk(w, h + px * 0.12);
    const y0 = px * 0.12;
    x.strokeStyle = '#1a2036'; x.lineWidth = px * 0.008;
    x.beginPath(); x.moveTo(w * 0.42, y0); x.lineTo(w * 0.5, 2); x.lineTo(w * 0.58, y0); x.stroke();
    x.beginPath(); x.moveTo(w * 0.4, 2); x.lineTo(w * 0.6, 2); x.stroke();
    rr(x, 2, y0, w - 4, h * 0.9, h * 0.18); x.fillStyle = '#26408a'; x.fill();
    x.fillStyle = '#e8e0cc'; x.fillRect(4, y0 + h * 0.55, w - 8, h * 0.16);
    for (let i = 0; i < 9; i++) {
      const wx = w * 0.06 + i * w * 0.1, wy = y0 + h * 0.15;
      x.fillStyle = '#ffd98a'; rr(x, wx, wy, w * 0.075, h * 0.3, 2); x.fill();
    }
    x.fillStyle = '#10142a'; x.fillRect(w * 0.12, y0 + h * 0.86, w * 0.12, h * 0.08); x.fillRect(w * 0.76, y0 + h * 0.86, w * 0.12, h * 0.08);
    return c;
  }

  // a block of ice: glassy body, a lighter top, cracks and a dusting of snow
  function makeIce(px) {
    const w = px, h = px * 0.6;
    const [c, x] = mk(w, h);
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(214,242,255,0.97)'); g.addColorStop(0.5, 'rgba(128,196,238,0.94)'); g.addColorStop(1, 'rgba(58,118,188,0.97)');
    rr(x, w * 0.03, h * 0.1, w * 0.94, h * 0.88, h * 0.08); x.fillStyle = g; x.fill();
    x.lineWidth = px * 0.02; x.strokeStyle = 'rgba(236,250,255,0.95)'; x.stroke();
    x.fillStyle = 'rgba(240,252,255,0.75)'; rr(x, w * 0.05, h * 0.11, w * 0.9, h * 0.16, h * 0.06); x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.7)'; x.lineWidth = px * 0.012;
    x.beginPath(); x.moveTo(w * 0.22, h * 0.32); x.lineTo(w * 0.34, h * 0.55); x.lineTo(w * 0.28, h * 0.8); x.stroke();
    x.beginPath(); x.moveTo(w * 0.66, h * 0.3); x.lineTo(w * 0.6, h * 0.5); x.lineTo(w * 0.74, h * 0.7); x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(w * 0.1, h * 0.3, w * 0.05, h * 0.55);
    x.beginPath(); x.moveTo(w * 0.02, h * 0.16); x.quadraticCurveTo(w * 0.3, -h * 0.04, w * 0.55, h * 0.08); x.quadraticCurveTo(w * 0.8, h * 0.0, w * 0.98, h * 0.16);
    x.lineTo(w * 0.98, h * 0.2); x.quadraticCurveTo(w * 0.5, h * 0.12, w * 0.02, h * 0.22); x.closePath(); x.fillStyle = '#f4f8ff'; x.fill();
    return c;
  }

  function makeMoon(px) {
    const [c, x] = mk(px, px);
    const cx = px / 2, R = px * 0.16;
    const g = x.createRadialGradient(cx, cx, R * 0.8, cx, cx, px / 2);
    g.addColorStop(0, 'rgba(220,230,255,0.35)'); g.addColorStop(0.3, 'rgba(170,190,255,0.1)'); g.addColorStop(1, 'rgba(150,170,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, px, px);
    const mg = x.createRadialGradient(cx - R * 0.3, cx - R * 0.3, R * 0.1, cx, cx, R);
    mg.addColorStop(0, '#fffdf2'); mg.addColorStop(1, '#d8dcea');
    x.beginPath(); x.arc(cx, cx, R, 0, TAU); x.fillStyle = mg; x.fill();
    const r = G.RNG(7);
    x.fillStyle = 'rgba(160,170,200,0.16)';
    for (let i = 0; i < 7; i++) { const a = r() * TAU, d = R * (0.25 + r() * 0.5); x.beginPath(); x.arc(cx + Math.cos(a) * d, cx + Math.sin(a) * d, R * (0.06 + r() * 0.1), 0, TAU); x.fill(); }
    x.beginPath(); x.ellipse(cx - R * 0.2, cx + R * 0.1, R * 0.35, R * 0.22, 0.4, 0, TAU); x.fill();
    return c;
  }

  // ---------- far panorama: mountains across the fjord, the city lights, the cathedral, the tower ----------
  function makeFar(wCss, hCss, k) {
    const W = Math.ceil(wCss * k), H = Math.ceil(hCss * k);
    const [c, x] = mk(W, H);
    x.scale(k, k);
    const w = wCss, h = hCss;
    const r = G.RNG(1997);
    // peaky ridges that tile seamlessly (integer frequencies over the width)
    // sums of slightly skewed triangle waves make jagged, mountain-like ridges
    const tri = (v, sk) => { v -= Math.floor(v); return v < sk ? v / sk : (1 - v) / (1 - sk); };
    const ridge = (y0, amp, freqs, seed) => {
      const rr2 = G.RNG(seed), ph = freqs.map(() => rr2()), sk = freqs.map(() => 0.35 + rr2() * 0.3), wt = freqs.map((f, i) => 1 / (1 + i * 1.3));
      const tot = wt.reduce((a, b) => a + b, 0);
      return (px) => y0 - (amp / tot) * freqs.reduce((a, f, i) => a + wt[i] * Math.pow(tri((px / w) * f + ph[i], sk[i]), 1.25), 0);
    };
    const fy = h * 0.72;                       // the waterline of the fjord
    // far mountains across the fjord, snow lit by the moon
    const m1 = ridge(fy - h * 0.05, h * 0.46, [4, 9, 17, 31, 61], 3);
    x.beginPath(); x.moveTo(0, fy + 2);
    for (let px = 0; px <= w; px += 3) x.lineTo(px, m1(px));
    x.lineTo(w, fy + 2); x.closePath();
    let g = x.createLinearGradient(0, fy - h * 0.52, 0, fy);
    g.addColorStop(0, '#a4b0dc'); g.addColorStop(0.35, '#6a76aa'); g.addColorStop(1, '#262c5c');
    x.fillStyle = g; x.fill();
    // a haze over their feet
    g = x.createLinearGradient(0, fy - h * 0.2, 0, fy);
    g.addColorStop(0, 'rgba(40,44,100,0)'); g.addColorStop(1, 'rgba(40,44,100,0.75)');
    x.fillStyle = g; x.fillRect(0, fy - h * 0.2, w, h * 0.2 + 2);
    const m2 = ridge(fy - h * 0.01, h * 0.13, [6, 13, 29], 9);
    x.beginPath(); x.moveTo(0, fy + 2);
    for (let px = 0; px <= w; px += 3) x.lineTo(px, m2(px));
    x.lineTo(w, fy + 2); x.closePath();
    g = x.createLinearGradient(0, fy - h * 0.15, 0, fy);
    g.addColorStop(0, '#3a4478'); g.addColorStop(1, '#1a2050');
    x.fillStyle = g; x.fill();
    // villages along the far shore
    for (let i = 0; i < 160; i++) { const px = r() * w; x.fillStyle = r() < 0.7 ? 'rgba(255,210,140,0.75)' : 'rgba(200,220,255,0.6)'; x.fillRect(px, fy - 1 - r() * 5, 0.9, 0.9); }
    // the fjord
    g = x.createLinearGradient(0, fy, 0, h);
    g.addColorStop(0, '#1a2252'); g.addColorStop(1, '#0a0f2a');
    x.fillStyle = g; x.fillRect(0, fy, w, h - fy);
    x.fillStyle = 'rgba(170,190,255,0.14)';
    for (let i = 0; i < 90; i++) x.fillRect(r() * w, fy + 2 + r() * (h - fy - 4), 6 + r() * 34, 0.8);
    // the city on the near shore: a low peninsula with lights, the cathedral and the tower on its hill
    const cityX = w * 0.5, cityW = w * 0.3;
    const land = (px) => {
      const t = (px - (cityX - cityW)) / (cityW * 2);
      if (t <= 0 || t >= 1) return h + 2;
      const bump = Math.pow(Math.sin(t * Math.PI), 0.6);
      const hill = t > 0.7 ? Math.pow(Math.sin(((t - 0.7) / 0.3) * Math.PI), 1.5) * h * 0.07 : 0;
      return fy + 10 - bump * h * 0.06 - hill + Math.sin(px * 0.05) * 0.8;
    };
    x.beginPath(); x.moveTo(cityX - cityW, h + 2);
    for (let px = cityX - cityW; px <= cityX + cityW; px += 3) x.lineTo(px, land(px));
    x.lineTo(cityX + cityW, h + 2); x.closePath();
    x.fillStyle = '#121838'; x.fill();
    // warm glow over the city (flattened so it stays low)
    x.save(); x.translate(cityX, fy + 8); x.scale(1, 0.16);
    g = x.createRadialGradient(0, 0, 0, 0, 0, cityW);
    g.addColorStop(0, 'rgba(255,170,90,0.4)'); g.addColorStop(1, 'rgba(255,150,80,0)');
    x.fillStyle = g; x.fillRect(-cityW, -cityW, cityW * 2, cityW * 2);
    x.restore();
    // lights, denser in the middle
    for (let i = 0; i < 900; i++) {
      const t = r(), px = cityX - cityW + (0.5 + (t - 0.5) * Math.pow(r(), 0.5) * 2 * 0.5 + 0.5 * (t - 0.5)) * cityW * 2 * 0.98;
      const top = land(px) + 1.5;
      if (top > h) continue;
      const py = top + Math.pow(r(), 1.4) * (h - top);
      const warm = r();
      x.fillStyle = warm < 0.65 ? 'rgba(255,214,140,0.95)' : warm < 0.88 ? 'rgba(255,170,90,0.9)' : 'rgba(210,230,255,0.85)';
      const sz = r() < 0.08 ? 1.5 : 0.9;
      x.fillRect(px, py, sz, sz);
    }
    // the bridge lights over the river mouth
    for (let i = 0; i < 12; i++) { x.fillStyle = 'rgba(255,230,170,0.9)'; x.fillRect(cityX - cityW * 0.45 + i * 2.2, land(cityX - cityW * 0.45) + 3, 1, 1); }
    // reflections in the fjord
    for (let i = 0; i < 60; i++) { const px = cityX - cityW * 0.9 + r() * cityW * 1.8; x.fillStyle = 'rgba(255,190,110,0.16)'; x.fillRect(px, fy + 1 + r() * 3, 0.9, 4 + r() * 10); }
    // Nidaros cathedral (floodlit stone): west front with two towers, nave, crossing tower with a copper spire
    const kx = cityX - cityW * 0.18, ky = land(kx) + 2, s = h * 0.0017;
    g = x.createRadialGradient(kx, ky - 18 * s, 0, kx, ky - 18 * s, 60 * s);
    g.addColorStop(0, 'rgba(255,220,160,0.35)'); g.addColorStop(1, 'rgba(255,220,160,0)');
    x.fillStyle = g; x.fillRect(kx - 70 * s, ky - 80 * s, 140 * s, 90 * s);
    x.save(); x.translate(kx, ky);
    const stone = x.createLinearGradient(0, -55 * s, 0, 0);
    stone.addColorStop(0, '#fbe6bc'); stone.addColorStop(1, '#b39570');
    x.fillStyle = stone;
    x.fillRect(-24 * s, -20 * s, 46 * s, 20 * s);
    x.beginPath(); x.moveTo(-24 * s, -20 * s); x.lineTo(-1 * s, -27 * s); x.lineTo(22 * s, -20 * s); x.fill();
    x.fillRect(-44 * s, -30 * s, 22 * s, 30 * s);
    x.fillRect(-45 * s, -40 * s, 8 * s, 40 * s); x.fillRect(-29 * s, -40 * s, 8 * s, 40 * s);
    x.beginPath(); x.moveTo(-45.5 * s, -40 * s); x.lineTo(-41 * s, -52 * s); x.lineTo(-36.5 * s, -40 * s); x.fill();
    x.beginPath(); x.moveTo(-29.5 * s, -40 * s); x.lineTo(-25 * s, -52 * s); x.lineTo(-20.5 * s, -40 * s); x.fill();
    x.fillRect(2 * s, -36 * s, 11 * s, 16 * s);
    x.beginPath(); x.moveTo(1.5 * s, -36 * s); x.lineTo(7.5 * s, -66 * s); x.lineTo(13.5 * s, -36 * s); x.fillStyle = '#6a9a86'; x.fill();
    x.fillStyle = 'rgba(255,244,210,0.95)';
    x.beginPath(); x.arc(-33 * s, -21 * s, 3 * s, 0, TAU); x.fill();
    for (let i = 0; i < 4; i++) x.fillRect((-18 + i * 9) * s, -15 * s, 2.2 * s, 7 * s);
    x.restore();
    // the telecom tower on its hill, with the red light
    const tx = cityX + cityW * 0.72, ty = land(tx) + 1;
    x.fillStyle = '#1c2350';
    x.fillRect(tx - 1.1, ty - h * 0.11, 2.2, h * 0.11);
    x.beginPath(); x.ellipse(tx, ty - h * 0.1, 3.6, 2, 0, 0, TAU); x.fill();
    x.fillRect(tx - 0.4, ty - h * 0.145, 0.8, h * 0.05);
    x.fillStyle = 'rgba(255,220,150,0.95)'; x.fillRect(tx - 2.8, ty - h * 0.101, 5.6, 0.8);
    x.fillStyle = '#ff4040'; x.beginPath(); x.arc(tx, ty - h * 0.147, 1.1, 0, TAU); x.fill();
    // a small island fortress in the fjord
    const ix = cityX - cityW * 1.25, iy = fy + 7;
    x.fillStyle = '#121838'; x.beginPath(); x.ellipse(ix, iy, 13, 3, 0, Math.PI, TAU); x.fill();
    x.fillRect(ix - 4, iy - 6, 8, 4);
    x.fillStyle = 'rgba(255,214,140,0.85)'; x.fillRect(ix - 2, iy - 4.5, 1, 1); x.fillRect(ix + 1.5, iy - 4.5, 1, 1);
    return c;
  }

  function makeStarfield(wCss, hCss, k) {
    const [c, x] = mk(wCss * k, hCss * k);
    x.scale(k, k);
    const r = G.RNG(42);
    const n = Math.floor((wCss * hCss) / 900);
    for (let i = 0; i < n; i++) {
      const sx = r() * wCss, sy = r() * hCss, b = r();
      const a = (0.25 + b * 0.75) * (1 - sy / hCss * 0.6);
      x.fillStyle = `rgba(${220 + r() * 35 | 0},${225 + r() * 30 | 0},255,${a.toFixed(2)})`;
      const s = b > 0.93 ? 1.6 : b > 0.7 ? 1.1 : 0.7;
      x.fillRect(sx, sy, s, s);
    }
    return c;
  }

  // ---------- houses (one cached sprite each, painted in metres at a reference scale) ----------
  const WALLS = ['#d9a441', '#a8322d', '#ece4cf', '#5f8a5a', '#4f6f9a', '#c97f7f', '#5a3a26', '#7a2e22'];
  const houseCache = new Map();
  function houseSprite(hs, T) {
    let e = houseCache.get(hs.id);
    const ref = Math.min(46, Math.max(24, (G.H / 17) * 1.1)) * G.rs;
    if (e && Math.abs(e.ref - ref) < 0.5) return e;
    const x0 = hs.x0 - 0.6, x1 = hs.x1 + 0.4;
    const top = Math.min(hs.yr, hs.chimney.top) - 1.6, bot = hs.yg + 0.4;
    const W = (x1 - x0) * ref, H = (bot - top) * ref;
    const [c, x] = mk(W, H);
    x.scale(ref, ref);
    x.translate(-x0, -top);
    const r = G.RNG(hs.seed);
    const wallC = WALLS[hs.style % WALLS.length];
    const roofY = (px) => T.h(px);
    const bx0 = hs.x0 + 0.35, bx1 = hs.x1 - 0.25;
    // the walls under the roof
    x.beginPath();
    x.moveTo(bx0, roofY(bx0) + 0.3);
    for (let px = bx0; px <= bx1; px += 0.25) x.lineTo(px, roofY(px) + 0.3);
    x.lineTo(bx1, hs.yg); x.lineTo(bx0, hs.yg); x.closePath();
    const wg = x.createLinearGradient(0, hs.yr, 0, hs.yg);
    wg.addColorStop(0, shade(wallC, -0.2)); wg.addColorStop(1, shade(wallC, -0.55));
    x.fillStyle = wg; x.fill();
    x.save(); x.clip();
    // planks
    x.strokeStyle = 'rgba(0,0,0,0.22)'; x.lineWidth = 0.035;
    if (hs.style >= 6) { for (let py = hs.yg; py > hs.yr - 1; py -= 0.28) { x.beginPath(); x.moveTo(bx0, py); x.lineTo(bx1, py); x.stroke(); } }
    else { for (let px = bx0 + 0.18; px < bx1; px += 0.22) { x.beginPath(); x.moveTo(px, hs.yr - 1); x.lineTo(px, hs.yg); x.stroke(); } }
    // moonlight from the upper left
    const mg = x.createLinearGradient(bx0, 0, bx1, 0);
    mg.addColorStop(0, 'rgba(160,180,255,0.12)'); mg.addColorStop(1, 'rgba(0,0,30,0.25)');
    x.fillStyle = mg; x.fillRect(bx0, hs.yr - 1, bx1 - bx0, hs.yg - hs.yr + 1);
    x.restore();
    // corner boards
    x.fillStyle = shade(wallC, 0.35);
    x.fillRect(bx1 - 0.12, roofY(bx1) + 0.3, 0.12, hs.yg - roofY(bx1) - 0.3);
    // windows: warm light, a candle bridge or an advent star in some
    const wTop = Math.max(roofY(bx1), hs.ye) + 0.7;
    const floors = hs.yg - wTop > 2.6 ? 2 : 1;
    const span = bx1 - bx0;
    const nw = Math.max(1, Math.floor(span / 2.4));
    for (let f = 0; f < floors; f++) {
      for (let i = 0; i < nw; i++) {
        const wx = bx0 + (span * (i + 0.5)) / nw - 0.4;
        const wy = hs.yg - 1.6 - f * 1.4;
        if (wy < roofY(wx + 0.4) + 0.5) continue;
        const lit = r() < 0.85;
        if (lit) {
          const gg = x.createRadialGradient(wx + 0.4, wy + 0.5, 0, wx + 0.4, wy + 0.5, 1.3);
          gg.addColorStop(0, 'rgba(255,190,100,0.45)'); gg.addColorStop(1, 'rgba(255,190,100,0)');
          x.fillStyle = gg; x.fillRect(wx - 1, wy - 0.9, 2.8, 2.8);
        }
        x.fillStyle = '#f4f0e6'; x.fillRect(wx - 0.07, wy - 0.07, 0.94, 1.14);
        const lg = x.createLinearGradient(0, wy, 0, wy + 1);
        lg.addColorStop(0, lit ? '#ffe39a' : '#2a3050'); lg.addColorStop(1, lit ? '#ffb85a' : '#1a2038');
        x.fillStyle = lg; x.fillRect(wx, wy, 0.8, 1);
        x.fillStyle = '#f4f0e6'; x.fillRect(wx + 0.37, wy, 0.06, 1); x.fillRect(wx, wy + 0.46, 0.8, 0.06);
        if (lit && r() < 0.45) {
          if (r() < 0.5) { // advent star
            x.fillStyle = '#fff3c0'; starPath(x, wx + 0.4, wy + 0.3, 0.2, 0.08, 7, -Math.PI / 2); x.fill();
            x.strokeStyle = 'rgba(80,40,0,0.5)'; x.lineWidth = 0.015; x.beginPath(); x.moveTo(wx + 0.4, wy); x.lineTo(wx + 0.4, wy + 0.1); x.stroke();
          } else { // candle bridge
            x.fillStyle = '#6a4020';
            x.beginPath(); x.moveTo(wx + 0.08, wy + 0.95); x.lineTo(wx + 0.4, wy + 0.72); x.lineTo(wx + 0.72, wy + 0.95); x.closePath(); x.fill();
            x.fillStyle = '#fff4d0';
            for (let k2 = 0; k2 < 7; k2++) { const cx2 = wx + 0.12 + k2 * 0.093, cy2 = wy + 0.93 - (3 - Math.abs(k2 - 3)) * 0.07; x.beginPath(); x.arc(cx2, cy2 - 0.05, 0.025, 0, TAU); x.fill(); }
          }
        }
        // snow on the sill
        x.fillStyle = '#eef3ff'; rr(x, wx - 0.1, wy + 1.03, 1.0, 0.1, 0.05); x.fill();
      }
    }
    // a door with a wreath on the lower floor of the front
    if (span > 3) {
      const dx = bx0 + span * 0.18, dy = hs.yg - 1.9;
      x.fillStyle = shade(wallC, -0.65); x.fillRect(dx, dy, 0.85, 1.9);
      x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(dx + 0.08, dy + 0.1, 0.3, 0.75); x.fillRect(dx + 0.47, dy + 0.1, 0.3, 0.75);
      x.beginPath(); x.arc(dx + 0.425, dy + 0.55, 0.22, 0, TAU); x.lineWidth = 0.1; x.strokeStyle = '#1f5a2e'; x.stroke();
      x.fillStyle = '#d8283a'; x.fillRect(dx + 0.38, dy + 0.72, 0.09, 0.12);
      const lg = x.createRadialGradient(dx + 0.425, dy - 0.25, 0, dx + 0.425, dy - 0.25, 0.9);
      lg.addColorStop(0, 'rgba(255,210,140,0.7)'); lg.addColorStop(1, 'rgba(255,210,140,0)');
      x.fillStyle = lg; x.fillRect(dx - 0.6, dy - 1.2, 2, 2);
      x.fillStyle = '#ffe9b0'; x.fillRect(dx + 0.35, dy - 0.3, 0.15, 0.12);
    }
    // the roof: dark edge, then a thick layer of snow that is the surface the sled rides on
    x.beginPath();
    x.moveTo(hs.x0, roofY(hs.x0 + 0.001));
    for (let px = hs.x0; px <= hs.x1; px += 0.1) x.lineTo(px, roofY(Math.min(px, hs.x1 - 0.001)));
    x.lineTo(hs.x1 + 0.12, roofY(hs.x1 - 0.001) + 0.05);
    x.lineTo(hs.x1 + 0.12, roofY(hs.x1 - 0.001) + 0.4);
    for (let px = hs.x1; px >= hs.x0; px -= 0.1) x.lineTo(px, roofY(Math.min(Math.max(px, hs.x0 + 0.001), hs.x1 - 0.001)) + 0.42);
    x.closePath();
    x.fillStyle = hs.style >= 6 ? '#3a2a20' : '#2a2a36'; x.fill();
    x.beginPath();
    x.moveTo(hs.x0 - 0.05, roofY(hs.x0 + 0.001));
    for (let px = hs.x0; px <= hs.x1; px += 0.1) x.lineTo(px, roofY(Math.min(px, hs.x1 - 0.001)));
    x.lineTo(hs.x1 + 0.16, roofY(hs.x1 - 0.001) + 0.08);
    x.quadraticCurveTo(hs.x1 + 0.2, roofY(hs.x1 - 0.001) + 0.24, hs.x1 + 0.02, roofY(hs.x1 - 0.001) + 0.24);
    for (let px = hs.x1; px >= hs.x0; px -= 0.1) x.lineTo(px, roofY(Math.min(Math.max(px, hs.x0 + 0.001), hs.x1 - 0.001)) + 0.2 + Math.sin(px * 7) * 0.02);
    x.closePath();
    const sg = x.createLinearGradient(0, hs.yr - 0.3, 0, hs.ye + 0.4);
    sg.addColorStop(0, '#ffffff'); sg.addColorStop(1, '#c8d6f4');
    x.fillStyle = sg; x.fill();
    // icicles along the front eave
    x.fillStyle = 'rgba(220,235,255,0.85)';
    const ey = roofY(hs.x1 - 0.001) + 0.4;
    for (let k = 0; k < 6; k++) { const ix = hs.x1 - 0.2 - k * 0.32 - r() * 0.1; const iy = roofY(ix) + 0.42; x.beginPath(); x.moveTo(ix - 0.05, iy); x.lineTo(ix + 0.05, iy); x.lineTo(ix, iy + 0.18 + r() * 0.3); x.fill(); }
    // string lights under the front eave
    const cols = ['#ff5a6a', '#ffd34a', '#6aff9a', '#6ab0ff', '#ff9a3a'];
    for (let px = hs.xr1 + 0.3, k = 0; px < hs.x1 - 0.1; px += 0.42, k++) {
      const py = roofY(px) + 0.55 + Math.sin(k * 1.3) * 0.04;
      const gg = x.createRadialGradient(px, py, 0, px, py, 0.22);
      gg.addColorStop(0, cols[k % 5]); gg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gg; x.fillRect(px - 0.25, py - 0.25, 0.5, 0.5);
      x.fillStyle = cols[k % 5]; x.beginPath(); x.arc(px, py, 0.05, 0, TAU); x.fill();
    }
    void ey;
    // the chimney
    const ch = hs.chimney;
    const cw = 0.62;
    x.fillStyle = '#6e3228';
    x.fillRect(ch.x - cw / 2, ch.top, cw, ch.base - ch.top + 0.3);
    x.strokeStyle = 'rgba(30,10,8,0.45)'; x.lineWidth = 0.03;
    for (let py = ch.top + 0.18; py < ch.base + 0.2; py += 0.17) { x.beginPath(); x.moveTo(ch.x - cw / 2, py); x.lineTo(ch.x + cw / 2, py); x.stroke(); }
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(ch.x + cw * 0.1, ch.top, cw * 0.4, ch.base - ch.top + 0.3);
    x.fillStyle = '#4a2018'; x.fillRect(ch.x - cw / 2 - 0.06, ch.top - 0.08, cw + 0.12, 0.14);
    x.fillStyle = '#f2f6ff'; rr(x, ch.x - cw / 2 - 0.1, ch.top - 0.2, cw + 0.2, 0.16, 0.08); x.fill();
    x.fillStyle = '#1a0c08'; x.fillRect(ch.x - cw / 2 + 0.08, ch.top - 0.07, cw - 0.16, 0.05);
    e = { c, ref, x0, top, w: x1 - x0, h: bot - top };
    houseCache.set(hs.id, e);
    if (houseCache.size > 14) houseCache.delete(houseCache.keys().next().value);
    return e;
  }

  // ---------- build at the current resolution ----------
  const A = (G.art = {
    spr: {},
    key: '',
    shade, houseSprite, drawSpruce, makePresent,
    GIFT,
    build(force) {
      const k = G.rs;
      const key = k.toFixed(3) + ':' + G.W + 'x' + G.H;
      if (key === this.key && !force) return;
      const scaleChanged = !this.key || this.key.split(':')[0] !== key.split(':')[0];
      this.key = key;
      const S = this.spr;
      if (scaleChanged || !S.star) {
        houseCache.clear();
        S.star = makeStar(Math.ceil(64 * k));
        S.present = GIFT.map((_, i) => makePresent(Math.ceil(64 * k), i));
        S.puff = glow(Math.ceil(64 * k), [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(240,246,255,0.6)'], [1, 'rgba(230,240,255,0)']]);
        S.warm = glow(Math.ceil(64 * k), [[0, 'rgba(255,214,140,0.9)'], [0.35, 'rgba(255,170,80,0.35)'], [1, 'rgba(255,150,60,0)']]);
        S.cold = glow(Math.ceil(64 * k), [[0, 'rgba(200,230,255,0.9)'], [0.4, 'rgba(140,190,255,0.3)'], [1, 'rgba(120,170,255,0)']]);
        S.gold = glow(Math.ceil(64 * k), [[0, 'rgba(255,240,170,1)'], [0.3, 'rgba(255,200,80,0.5)'], [1, 'rgba(255,180,40,0)']]);
        S.flake = glow(Math.ceil(16 * k), [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
        S.moon = makeMoon(Math.ceil(220 * k));
        const lit = { col: '#24524a', dark: '#0f2a2c', snow: '#e8f0ff', trunk: '#2a1c18' };
        S.trees = [0, 1, 2, 3].map((i) => makeTree(Math.ceil(240 * k), 100 + i * 17, lit));
        S.treesMid = [0, 1, 2].map((i) => makeTree(Math.ceil(110 * k), 300 + i * 11, { col: '#1e2d52', dark: '#141f3e', snow: '#8a9ccc', trunk: '#141a33' }));
        S.treesFar = [0, 1].map((i) => makeTree(Math.ceil(70 * k), 500 + i * 7, { col: '#28366a', dark: '#1e2a58', snow: '#6676aa', trunk: '#1e2a58' }));
        S.rocks = [0, 1, 2].map((i) => makeRock(Math.ceil(120 * k), 40 + i, false));
        S.log = makeRock(Math.ceil(200 * k), 77, true);
        S.ice = makeIce(Math.ceil(110 * k));
        S.cabinMid = [0, 1].map((i) => makeCabin(Math.ceil(70 * k), 60 + i, { wall: '#1a2448', roof: '#141c3c', snow: '#7a8cc0' }));
        S.cabinNear = [0, 1].map((i) => makeCabin(Math.ceil(120 * k), 80 + i, { wall: '#3a2a3a', roof: '#22203a', snow: '#c8d4f0' }));
        S.tram = makeTram(Math.ceil(150 * k));
      }
      // screen-sized pieces
      const fk = Math.min(k, 1.25);
      S.farH = Math.round(G.portrait ? Math.min(G.H * 0.36, G.W * 0.62) : G.H * 0.46);
      S.farW = Math.round(Math.max(G.W * 2.2, S.farH * 6));
      // the panorama in chunks, so a frame only holds on to the part it shows (Chrome flushes a canvas early once a
      // frame refers to more than 32 MB of pictures)
      const far = makeFar(S.farW, S.farH, fk);
      S.farK = far.width / S.farW;
      S.farCW = 512;
      S.far = [];
      const cw = Math.round(S.farCW * S.farK);
      for (let xd = 0; xd < far.width; xd += cw) {
        const w = Math.min(cw, far.width - xd);
        const [cc, cx] = mk(w, far.height);
        cx.drawImage(far, -xd, 0);
        S.far.push({ c: cc, x0: xd / S.farK, w: w / S.farK });
      }
      S.stars = makeStarfield(G.W, G.H * 0.75, Math.min(k, 1.5));
      // the vignette is a smooth gradient: a quarter of the resolution is plenty
      const [v, vx] = mk(G.W * Math.min(k, 1) / 4, G.H * Math.min(k, 1) / 4);
      const vg = vx.createRadialGradient(v.width / 2, v.height * 0.45, Math.min(v.width, v.height) * 0.35, v.width / 2, v.height * 0.5, Math.hypot(v.width, v.height) * 0.62);
      vg.addColorStop(0, 'rgba(4,6,20,0)'); vg.addColorStop(1, 'rgba(4,6,20,0.55)');
      vx.fillStyle = vg; vx.fillRect(0, 0, v.width, v.height);
      S.vignette = v;
    },
  });
})();
