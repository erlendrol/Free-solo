'use strict';
/* Art: everything is painted procedurally with Canvas 2D into cached pictures at device resolution.
   - glow sprites, flakes, sparks
   - the night sky (gradient, stars, moon) at half resolution, and a live aurora (small ImageData, stretched)
   - Strip: a horizontally endless layer painted lazily in chunks (mountains, forest, town, stands with crowd)
   - props: spruces, wooden houses, torches (flame frames), flags (wave frames), floodlights, banners
   Nothing here is drawn as a big path per frame. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;

  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return [c, c.getContext('2d')];
  }
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  function glow(size, stops) {
    const [c, x] = mk(size, size);
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [o, col] of stops) g.addColorStop(o, col);
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    return c;
  }
  function starPath(ctx, cx, cy, R, r, n, rot) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rad = i % 2 ? r : R; ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
    ctx.closePath();
  }
  G.starPath = starPath;
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  G.shade = shade;
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
  G.rgba = rgba;
  // a scale quantized to sixth-octave steps: cached pictures for a smoothly zooming camera
  G.pq = (v) => Math.pow(2, Math.round(Math.log2(Math.max(1, v)) * 6) / 6);

  const A = (G.art = {
    spr: {}, k: 0,
    mk, rr, glow,
    build(force) {
      const k = G.rs;
      if (!force && k === this.k) return;
      this.k = k;
      const S = this.spr;
      S.warm = glow(Math.ceil(64 * k), [[0, 'rgba(255,214,140,0.95)'], [0.35, 'rgba(255,170,80,0.35)'], [1, 'rgba(255,150,60,0)']]);
      S.cold = glow(Math.ceil(64 * k), [[0, 'rgba(210,235,255,0.95)'], [0.4, 'rgba(140,190,255,0.3)'], [1, 'rgba(120,170,255,0)']]);
      S.gold = glow(Math.ceil(64 * k), [[0, 'rgba(255,240,170,1)'], [0.3, 'rgba(255,200,80,0.5)'], [1, 'rgba(255,180,40,0)']]);
      S.flake = glow(Math.ceil(16 * k), [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
      S.puff = glow(Math.ceil(48 * k), [[0, 'rgba(255,255,255,0.9)'], [0.5, 'rgba(240,246,255,0.5)'], [1, 'rgba(230,240,255,0)']]);
      S.shadow = glow(Math.ceil(64 * k), [[0, 'rgba(10,20,50,0.45)'], [0.6, 'rgba(10,20,50,0.18)'], [1, 'rgba(10,20,50,0)']]);
      S.pool = glow(Math.ceil(128 * k), [[0, 'rgba(255,226,170,0.55)'], [0.5, 'rgba(255,210,150,0.18)'], [1, 'rgba(255,200,140,0)']]);
      S.red = glow(Math.ceil(32 * k), [[0, 'rgba(255,120,110,1)'], [0.4, 'rgba(255,60,50,0.4)'], [1, 'rgba(255,40,30,0)']]);
      S.green = glow(Math.ceil(32 * k), [[0, 'rgba(160,255,170,1)'], [0.4, 'rgba(60,255,120,0.4)'], [1, 'rgba(40,255,100,0)']]);
      this.torchFrames = null; this.flagFrames = new Map(); this.props = new Map();
      if (this.onBuild) this.onBuild();
    },

    // ---------- the night sky: gradient, stars and moon, at half resolution ----------
    skyCanvas(w, h, o) {
      o = o || {};
      const sc = G.rs * 0.5, key = [Math.round(w), Math.round(h), sc, o.seed || 0, o.moonX || 0.78, o.warm || 0].join('|');
      if (this.skyC && this.skyC.key === key) return this.skyC;
      const [c, x] = mk(w * sc, h * sc);
      x.scale(sc, sc);
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#03061a'); g.addColorStop(0.45, '#0a1638'); g.addColorStop(0.8, '#1a2c5c'); g.addColorStop(1, o.warm ? '#4a3d68' : '#2c3f74');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      // a faint milky band
      const r = G.RNG(o.seed || 3);
      x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 60; i++) {
        const t = r(), bx = t * w, by = h * (0.1 + 0.25 * t + Math.sin(t * 5) * 0.05);
        x.globalAlpha = 0.035; x.drawImage(this.spr.cold, bx - 60, by - 30, 120, 60);
      }
      x.globalAlpha = 1;
      // stars
      for (let i = 0; i < 260; i++) {
        const sx = r() * w, sy = Math.pow(r(), 1.4) * h * 0.85, b = r();
        const s = b > 0.97 ? 2.2 : b > 0.85 ? 1.5 : 1;
        x.fillStyle = `rgba(${220 + r() * 35 | 0},${225 + r() * 30 | 0},255,${0.35 + b * 0.6})`;
        x.fillRect(sx, sy, s, s);
        if (b > 0.97) { x.globalAlpha = 0.5; x.drawImage(this.spr.cold, sx - 6, sy - 6, 14, 14); x.globalAlpha = 1; }
      }
      // the moon
      const mx = w * (o.moonX || 0.78), my = h * 0.2, mr = Math.max(14, Math.min(w, h) * 0.035);
      x.globalAlpha = 0.6; x.drawImage(this.spr.cold, mx - mr * 6, my - mr * 6, mr * 12, mr * 12); x.globalAlpha = 1;
      x.globalCompositeOperation = 'source-over';
      const mg = x.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
      mg.addColorStop(0, '#fffef6'); mg.addColorStop(1, '#d9dfe8');
      x.beginPath(); x.arc(mx, my, mr, 0, TAU); x.fillStyle = mg; x.fill();
      x.fillStyle = 'rgba(150,160,180,0.35)';
      for (const [dx, dy, rr2] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [-0.05, 0.4, 0.12], [0.35, -0.35, 0.1]]) { x.beginPath(); x.arc(mx + dx * mr, my + dy * mr, rr2 * mr, 0, TAU); x.fill(); }
      this.skyC = { key, c, w, h, sc, mx, my };
      return this.skyC;
    },
    drawSky(ctx, w, h, o, yTop) {
      const S = this.skyCanvas(w, h, o);
      ctx.drawImage(S.c, 0, 0, S.c.width, S.c.height, 0, yTop || 0, w, h);
    },

    // ---------- the aurora: a small picture recomputed 15-30 times a second, stretched with additive blending ----------
    aurora: {
      W: 180, H: 56, t: 0, acc: 0, c: null, img: null, strength: 1,
      update(dt) {
        this.t += dt;
        this.acc += dt;
        const step = G.lowFx() ? 1 / 15 : 1 / 30;
        if (this.c && this.acc < step) return;
        this.acc = 0;
        if (!this.c) { const [c, x] = mk(this.W, this.H); this.c = c; this.x = x; this.img = x.createImageData(this.W, this.H); }
        const W = this.W, H = this.H, d = this.img.data, t = this.t;
        for (let i = 0; i < W; i++) {
          const u = i / W;
          // two curtains drifting slowly
          const e1 = H * (0.62 + 0.16 * Math.sin(u * 5.1 + t * 0.21) + 0.07 * Math.sin(u * 13 - t * 0.5));
          const e2 = H * (0.42 + 0.14 * Math.sin(u * 3.7 - t * 0.17 + 2) + 0.06 * Math.sin(u * 17 + t * 0.4));
          const ray = 0.55 + 0.45 * Math.sin(u * 61 + t * 0.9) * Math.sin(u * 23 - t * 0.6);
          const fade = Math.sin(Math.PI * u);
          const a1 = (0.55 + 0.45 * Math.sin(u * 4 + t * 0.3)) * fade, a2 = (0.4 + 0.4 * Math.sin(u * 6 - t * 0.25 + 1)) * fade;
          for (let j = 0; j < H; j++) {
            let v1 = j <= e1 ? Math.exp(-(e1 - j) / (H * 0.22)) : Math.exp(-(j - e1) * 0.9);
            let v2 = j <= e2 ? Math.exp(-(e2 - j) / (H * 0.18)) : Math.exp(-(j - e2) * 0.9);
            v1 *= a1 * ray; v2 *= a2 * (0.6 + 0.4 * ray);
            const up = 1 - j / H;
            const p = (j * W + i) * 4;
            d[p] = Math.min(255, (v1 * (40 + 150 * up * up) + v2 * (150 + 60 * up)) * this.strength);
            d[p + 1] = Math.min(255, (v1 * (255 - 120 * up * up) + v2 * (120 - 40 * up)) * this.strength);
            d[p + 2] = Math.min(255, (v1 * (150 + 60 * up) + v2 * (230)) * this.strength);
            d[p + 3] = 255;
          }
        }
        this.x.putImageData(this.img, 0, 0);
      },
      draw(ctx, x, y, w, h, alpha) {
        if (!this.c) this.update(0);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha == null ? 0.85 : alpha;
        ctx.drawImage(this.c, 1, 1, this.W - 2, this.H - 2, x, y, w, h);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      },
    },

    // ---------- props ----------
    // a snowy spruce (lit = foreground colours, else a tinted silhouette)
    spruce(x, cx, base, h, seed, o) {
      const r = G.RNG(seed);
      const tiers = 6 + Math.floor(r() * 3), w = h * (0.34 + r() * 0.08);
      o = o || {};
      x.fillStyle = o.trunk || '#2a1c18';
      x.fillRect(cx - h * 0.025, base - h * 0.08, h * 0.05, h * 0.08);
      for (let i = 0; i < tiers; i++) {
        const f = i / tiers, ty = base - h * 0.07 - f * h * 0.9, tw = w * (1 - f * 0.86) * (0.9 + r() * 0.2), th = h * 0.2;
        x.fillStyle = o.col || '#123a2c';
        x.beginPath(); x.moveTo(cx, ty - th); x.lineTo(cx + tw, ty + th * 0.15); x.quadraticCurveTo(cx, ty - th * 0.05, cx - tw, ty + th * 0.15); x.closePath(); x.fill();
        if (o.dark) { x.fillStyle = o.dark; x.beginPath(); x.moveTo(cx, ty - th); x.lineTo(cx + tw, ty + th * 0.15); x.quadraticCurveTo(cx + tw * 0.3, ty + th * 0.02, cx, ty - th * 0.2); x.closePath(); x.fill(); }
        // snow on the tier
        x.fillStyle = o.snow || '#e8f0ff';
        x.beginPath(); x.moveTo(cx, ty - th * 0.98); x.lineTo(cx - tw * 0.75, ty + th * 0.02); x.quadraticCurveTo(cx - tw * 0.2, ty - th * 0.22, cx + tw * 0.15, ty - th * 0.3); x.closePath(); x.fill();
      }
    },
    // a wooden house front: w x h body, roof, windows, door; style: 0 red, 1 yellow, 2 white, 3 dark log
    house(x, cx, base, w, h, seed, o) {
      const r = G.RNG(seed);
      o = o || {};
      const style = o.style != null ? o.style : Math.floor(r() * 4);
      const body = ['#8e2a20', '#c99a3a', '#dcd8cc', '#4a3020', '#2f4f6e'][style];
      const dim = o.dim == null ? 0 : o.dim;
      const bx = cx - w / 2, by = base - h;
      x.fillStyle = shade(body, -dim);
      x.fillRect(bx, by, w, h);
      // planks
      x.fillStyle = 'rgba(0,0,0,0.12)';
      for (let px = bx + 3; px < bx + w; px += Math.max(2.5, w / 14)) x.fillRect(px, by, Math.max(0.6, w / 90), h);
      // roof with snow
      const rh = h * (0.45 + r() * 0.15), ov = w * 0.08;
      x.fillStyle = shade('#3a2a2a', -dim * 0.5);
      x.beginPath(); x.moveTo(bx - ov, by); x.lineTo(cx, by - rh); x.lineTo(bx + w + ov, by); x.closePath(); x.fill();
      x.fillStyle = shade('#eef4ff', -dim * 0.6);
      x.beginPath(); x.moveTo(bx - ov * 1.2, by + 1); x.lineTo(cx, by - rh - h * 0.06); x.lineTo(bx + w + ov * 1.2, by + 1); x.lineTo(bx + w + ov * 0.8, by - h * 0.05); x.lineTo(cx, by - rh + h * 0.03); x.lineTo(bx - ov * 0.8, by - h * 0.05); x.closePath(); x.fill();
      // chimney
      if (r() < 0.7) { const chx = cx + w * (0.15 + r() * 0.15); x.fillStyle = shade('#5a3a30', -dim); x.fillRect(chx, by - rh * 0.85, w * 0.08, rh * 0.5); x.fillStyle = '#eef4ff'; x.fillRect(chx - 1, by - rh * 0.88, w * 0.08 + 2, h * 0.04); }
      // windows (warm), white frames, some with a star or candles
      const nw = Math.max(1, Math.round(w / (h * 0.55)));
      for (let i = 0; i < nw; i++) {
        const wx = bx + (w / nw) * (i + 0.5) - w * 0.07, wy = by + h * 0.28, ww = w * 0.14, wh = h * 0.32;
        const lit = r() < (o.lit == null ? 0.8 : o.lit);
        x.fillStyle = '#f2efe6'; x.fillRect(wx - 1.2, wy - 1.2, ww + 2.4, wh + 2.4);
        if (lit) { const wg = x.createLinearGradient(0, wy, 0, wy + wh); wg.addColorStop(0, '#ffe7a0'); wg.addColorStop(1, '#ffae48'); x.fillStyle = wg; }
        else x.fillStyle = '#1a2238';
        x.fillRect(wx, wy, ww, wh);
        x.fillStyle = '#f2efe6'; x.fillRect(wx + ww / 2 - 0.6, wy, 1.2, wh); x.fillRect(wx, wy + wh / 2 - 0.6, ww, 1.2);
        if (lit && o.glow !== false) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.35; x.drawImage(A.spr.warm, wx - ww, wy - wh, ww * 3, wh * 3); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
        if (lit && r() < 0.35) { x.fillStyle = '#fff6c8'; starPath(x, wx + ww / 2, wy + wh * 0.3, ww * 0.22, ww * 0.09, 5, -Math.PI / 2); x.fill(); }
      }
      // snow drift at the base
      x.fillStyle = shade('#e8f0ff', -dim * 0.4);
      x.beginPath(); x.ellipse(cx, base, w * 0.62, h * 0.08, 0, Math.PI, TAU); x.fill();
    },
    // the torch: a few flame frames (painted once) and a warm glow
    torchFrame(i) {
      if (!this.torchFrames) {
        const k = G.rs, s = 24;
        this.torchFrames = [];
        for (let f = 0; f < 6; f++) {
          const [c, x] = mk(s * k, s * 2 * k);
          x.scale(k, k);
          const r = G.RNG(f * 17 + 3), w = 6 + r() * 2, hh = 22 + r() * 8;
          const g = x.createLinearGradient(0, s * 2, 0, s * 2 - hh);
          g.addColorStop(0, '#fff2b0'); g.addColorStop(0.35, '#ffb03a'); g.addColorStop(0.75, '#e8461a'); g.addColorStop(1, 'rgba(200,40,10,0)');
          x.fillStyle = g;
          x.beginPath(); x.moveTo(s / 2 - w, s * 2); x.quadraticCurveTo(s / 2 - w * 1.1 + r() * 3, s * 2 - hh * 0.5, s / 2 + (r() - 0.5) * 6, s * 2 - hh);
          x.quadraticCurveTo(s / 2 + w * 1.1 - r() * 3, s * 2 - hh * 0.5, s / 2 + w, s * 2); x.closePath(); x.fill();
          x.fillStyle = 'rgba(255,255,230,0.8)'; x.beginPath(); x.ellipse(s / 2, s * 2 - 5, w * 0.45, 6, 0, 0, TAU); x.fill();
          this.torchFrames.push(c);
        }
      }
      return this.torchFrames[i % this.torchFrames.length];
    },
    // draw a torch on a pole at (x, base) with pole height h (css px); t = time for the flicker
    torch(ctx, x, base, h, t, seed) {
      ctx.fillStyle = '#3a2618'; ctx.fillRect(x - h * 0.03, base - h, h * 0.06, h);
      ctx.fillStyle = '#5a4030'; ctx.fillRect(x - h * 0.06, base - h, h * 0.12, h * 0.08);
      const f = this.torchFrame(Math.floor(t * 14 + (seed || 0) * 3));
      const fw = h * 0.42, fh = fw * 2, fl = 1 + 0.08 * Math.sin(t * 23 + (seed || 0));
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55 * fl;
      ctx.drawImage(this.spr.warm, x - h * 0.9, base - h - h * 1.05, h * 1.8, h * 1.8);
      ctx.globalAlpha = 1;
      ctx.drawImage(f, x - fw / 2, base - h - fh * 0.98 * fl, fw, fh * fl);
      ctx.globalCompositeOperation = 'source-over';
    },
    // a waving flag: frames painted once per kind; kind = 'no' (Norwegian) or [col1, col2] pennant or a seat colour
    flagFrame(kind, i, size) {
      const key = (Array.isArray(kind) ? kind.join(',') : kind) + '|' + Math.round(size) + '|' + G.rs;
      let fr = this.flagFrames.get(key);
      if (!fr) {
        fr = [];
        const k = G.rs, w = size, h = size * 0.68;
        for (let f = 0; f < 8; f++) {
          const [c, x] = mk((w + 4) * k, (h + 8) * k);
          x.scale(k, k);
          const ph = (f / 8) * TAU;
          // draw the flag as vertical strips displaced by a wave
          const N = Math.ceil(w / 1.5);
          for (let s2 = 0; s2 < N; s2++) {
            const u = s2 / N, dy = Math.sin(ph - u * 5) * u * h * 0.12, lum = 0.85 + 0.15 * Math.cos(ph - u * 5);
            const sx = 1 + u * w, sw = w / N + 0.6;
            x.save(); x.beginPath(); x.rect(sx, 0, sw, h + 8); x.clip(); x.translate(0, 3 + dy);
            paintFlag(x, kind, 1, 0, w, h);
            x.fillStyle = `rgba(0,0,20,${(1 - lum) * 1.6})`; x.fillRect(sx, 0, sw, h);
            x.restore();
          }
          fr.push(c);
        }
        this.flagFrames.set(key, fr);
        if (this.flagFrames.size > 40) this.flagFrames.delete(this.flagFrames.keys().next().value);
      }
      return fr[((i % 8) + 8) % 8];
    },
    // flag on a pole; size = flag width (css px)
    flag(ctx, kind, x, base, poleH, size, t, seed) {
      ctx.fillStyle = '#c8ccd8'; ctx.fillRect(x - 1, base - poleH, 2, poleH);
      ctx.fillStyle = '#ffd34a'; ctx.fillRect(x - 2, base - poleH - 3, 4, 3);
      const f = this.flagFrame(kind, Math.floor(t * 9 + (seed || 0)), size), k = G.rs;
      ctx.drawImage(f, x, base - poleH, f.width / k, f.height / k);
    },
    // a cached picture painted once per key (with a size in css px)
    prop(key, w, h, paint) {
      const kk = key + '|' + G.rs;
      let c = this.props.get(kk);
      if (!c) {
        const [cc, x] = mk(w * G.rs, h * G.rs);
        x.scale(G.rs, G.rs);
        paint(x, w, h);
        c = cc;
        this.props.set(kk, c);
        if (this.props.size > 120) this.props.delete(this.props.keys().next().value);
      }
      return c;
    },
  });

  // the Norwegian flag, a two-colour pennant pair or a plain seat colour with a white cross
  function paintFlag(x, kind, x0, y0, w, h) {
    if (kind === 'no') {
      x.fillStyle = '#ba0c2f'; x.fillRect(x0, y0, w, h);
      x.fillStyle = '#ffffff'; x.fillRect(x0 + w * 0.27, y0, w * 0.18, h); x.fillRect(x0, y0 + h * 0.37, w, h * 0.26);
      x.fillStyle = '#00205b'; x.fillRect(x0 + w * 0.31, y0, w * 0.1, h); x.fillRect(x0, y0 + h * 0.43, w, h * 0.14);
    } else if (Array.isArray(kind)) {
      x.fillStyle = kind[0]; x.fillRect(x0, y0, w, h);
      x.fillStyle = kind[1]; x.fillRect(x0, y0 + h * 0.5, w, h * 0.5);
      x.beginPath(); x.arc(x0 + w * 0.3, y0 + h * 0.5, h * 0.22, 0, TAU); x.fillStyle = kind[1]; x.fill();
      x.beginPath(); x.arc(x0 + w * 0.3, y0 + h * 0.5, h * 0.12, 0, TAU); x.fillStyle = kind[0]; x.fill();
    } else {
      x.fillStyle = kind; x.fillRect(x0, y0, w, h);
      x.fillStyle = 'rgba(255,255,255,0.9)'; x.fillRect(x0 + w * 0.28, y0, w * 0.14, h); x.fillRect(x0, y0 + h * 0.42, w, h * 0.16);
    }
  }
  A.paintFlag = paintFlag;

  // ---------- Strip: an endless horizontal layer painted lazily in chunks (css px; drawn on whole device px) ----------
  class Strip {
    // o: { h: height (css px), cw: chunk width (css px), paint(ctx, x0, w, h, key) }
    constructor(o) { this.o = o; this.cache = new Map(); this.k = 0; this.max = o.max || 14; }
    chunk(i, variant) {
      const k = G.rs * (this.o.res || 1), o = this.o;
      if (o.period) i = ((i % o.period) + o.period) % o.period;      // a repeating strip (e.g. the stands)
      if (k !== this.k) { this.cache.clear(); this.k = k; }
      const key = i + '|' + (variant || 0);
      let c = this.cache.get(key);
      if (c) { this.cache.delete(key); this.cache.set(key, c); return c; }
      const [cc, x] = mk(o.cw * k, o.h * k);
      x.setTransform(k, 0, 0, k, -i * o.cw * k, 0);
      o.paint(x, i * o.cw, o.cw, o.h, variant || 0);
      this.cache.set(key, cc);
      if (this.cache.size > this.max) this.cache.delete(this.cache.keys().next().value);
      return cc;
    }
    // ox: screen x (css px) of the layer's x = 0; y: screen y of its top
    draw(ctx, ox, y, variantOf, sw) {
      const o = this.o, k = G.rs, W = sw || G.W;
      const i0 = Math.floor(-ox / o.cw), i1 = Math.floor((W - ox) / o.cw);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      const res = o.res || 1;
      for (let i = i0; i <= i1; i++) {
        const c = this.chunk(i, variantOf ? variantOf(i) : 0);
        const dx = Math.round((ox + i * o.cw) * G.rsx), dy = Math.round(y * G.rsy);
        // soft layers are kept at a lower resolution (less image memory per frame) and drawn scaled
        if (res === 1) ctx.drawImage(c, dx, dy);
        else ctx.drawImage(c, dx, dy, Math.round((ox + (i + 1) * o.cw) * G.rsx) - dx, Math.round(o.h * G.rsy));
      }
      ctx.restore();
    }
    // paint ahead of time (spreads the cost): call once per frame with the next chunk index
    warm(i, variant) { this.chunk(i, variant); }
  }
  G.Strip = Strip;

  // ---------- painters for the strips (deterministic by world position) ----------
  // jagged moonlit mountains: per-column fill (lit side, shadow side, snow above the snow line)
  A.paintMountains = function (x, x0, w, h, o) {
    o = o || {};
    const seed = o.seed || 1, base = h, amp = h * (o.amp || 0.75);
    // peaks: one per slot, by hash; the ridge is the max of the peaks' triangles (sharp, alpine)
    const slot = 150 * (o.scale || 1);
    const peaks = [];
    for (let i = Math.floor((x0 - 400) / slot); i <= Math.ceil((x0 + w + 400) / slot); i++) {
      const px = i * slot + (G.hash(i, seed * 13) - 0.5) * slot * 0.8;
      const ph = amp * (0.35 + 0.65 * G.hash(i, seed * 17 + 1));
      const sl = 0.55 + G.hash(i, seed * 19 + 2) * 0.5, sr = 0.55 + G.hash(i, seed * 23 + 3) * 0.5;
      peaks.push({ px, py: base - ph, sl, sr, ph });
    }
    const ridge = (X) => {
      let y = base;
      for (const p of peaks) { const d = X - p.px; const yy = p.py + (d < 0 ? -d * p.sl : d * p.sr) + Math.sin(X * 0.09 + p.px) * 2; if (yy < y) y = yy; }
      return y;
    };
    const col = o.col || '#1d2a50', lit = o.lit || '#45578c', snow = o.snow || '#c4d0ee', snowSh = o.snowSh || '#7484b4';
    const X0 = x0 - 4, X1 = x0 + w + 4;
    const path = () => { x.beginPath(); x.moveTo(X0, base + 2); for (let X = X0; X <= X1; X += 3) x.lineTo(X, ridge(X)); x.lineTo(X1, ridge(X1)); x.lineTo(X1, base + 2); x.closePath(); };
    path(); x.fillStyle = col; x.fill();
    x.save(); path(); x.clip();
    // lit faces: the right flank of every peak (moonlight from the right), split by a spine from the summit
    for (const p of peaks) {
      if (p.px < X0 - 300 || p.px > X1 + 300) continue;
      x.fillStyle = lit;
      x.beginPath(); x.moveTo(p.px, p.py); x.lineTo(p.px + p.ph / p.sr, base); x.lineTo(p.px + p.ph * 0.12, base); x.closePath(); x.fill();
    }
    // snow above a ragged snow line
    const sline = (X) => base - amp * (0.5 + 0.06 * Math.sin(X * 0.031 + seed)) + Math.sin(X * 0.21 + seed) * 4 + Math.abs(Math.sin(X * 0.07)) * 6;
    const snowPath = () => { x.beginPath(); x.moveTo(X0, -10); for (let X = X0; X <= X1; X += 3) x.lineTo(X, sline(X)); x.lineTo(X1, -10); x.closePath(); };
    snowPath(); x.fillStyle = snowSh; x.fill();
    x.save(); snowPath(); x.clip();
    for (const p of peaks) {
      if (p.px < X0 - 300 || p.px > X1 + 300) continue;
      x.fillStyle = snow;
      x.beginPath(); x.moveTo(p.px, p.py); x.lineTo(p.px + p.ph / p.sr, base); x.lineTo(p.px + p.ph * 0.12, base); x.closePath(); x.fill();
      // a few gullies
      x.strokeStyle = 'rgba(40,50,100,0.35)'; x.lineWidth = 1.2;
      for (let k = 1; k <= 3; k++) { const gx = p.px - p.ph * 0.25 * k / p.sl; x.beginPath(); x.moveTo(gx, ridge(gx) + 2); x.lineTo(gx + 6 * k, ridge(gx) + p.ph * 0.35); x.stroke(); }
    }
    x.restore();
    x.restore();
    // haze at the foot
    const g = x.createLinearGradient(0, base - amp * 0.5, 0, base);
    g.addColorStop(0, rgba(o.haze || '#22306a', 0)); g.addColorStop(1, rgba(o.haze || '#22306a', 0.9));
    x.fillStyle = g; x.fillRect(x0, base - amp * 0.5, w, amp * 0.5);
  };

  // a forest hill: rolling ground, many spruce silhouettes with snow, a few cabins with lit windows
  A.paintForest = function (x, x0, w, h, o) {
    o = o || {};
    const seed = o.seed || 5, gy = (X) => h * (o.ground || 0.55) - Math.sin(X * 0.006 + seed) * h * 0.12 - Math.sin(X * 0.017 + seed * 2) * h * 0.05;
    // ground
    for (let X = x0 - 1; X < x0 + w + 1; X += 2) { x.fillStyle = o.ground2 || '#8fa0cc'; const y = gy(X); x.fillRect(X, y, 2.3, h - y); }
    const g = x.createLinearGradient(0, h * 0.3, 0, h);
    g.addColorStop(0, rgba(o.fog || '#5a6aa0', 0)); g.addColorStop(1, rgba(o.fog || '#5a6aa0', 0.55));
    // trees: one per slot, placed by hash
    const slot = o.slot || 9, th = h * (o.tree || 0.42);
    const i0 = Math.floor((x0 - th) / slot), i1 = Math.ceil((x0 + w + th) / slot);
    for (let i = i0; i <= i1; i++) {
      const hsh = G.hash(i, seed);
      if (hsh < (o.gap || 0.25)) continue;
      const X = i * slot + G.hash(i, seed + 1) * slot, hh = th * (0.55 + G.hash(i, seed + 2) * 0.6);
      A.spruce(x, X, gy(X) + 2, hh, (i * 7 + seed) | 0, { col: o.tree1 || '#13243e', dark: o.tree2 || '#0c1a30', snow: o.snowT || '#9fb0d8', trunk: '#0c1424' });
    }
    // cabins with warm windows
    if (o.cabins) {
      const cs = 260, j0 = Math.floor(x0 / cs) - 1, j1 = Math.ceil((x0 + w) / cs);
      for (let j = j0; j <= j1; j++) {
        if (G.hash(j, seed + 9) < 0.45) continue;
        const X = j * cs + G.hash(j, seed + 10) * cs * 0.6, sz = h * 0.13;
        A.house(x, X, gy(X) + 2, sz * 1.5, sz, j * 13 + seed, { dim: 0.45, style: Math.floor(G.hash(j, seed + 11) * 4) });
      }
    }
    x.fillStyle = g; x.fillRect(x0, h * 0.3, w, h * 0.7);
  };

  // the town: a row of wooden houses on a slope, a white church with a spire, street lights
  A.paintTown = function (x, x0, w, h, o) {
    o = o || {};
    const seed = o.seed || 21;
    const gy = (X) => h * 0.82 - Math.sin(X * 0.004 + seed) * h * 0.08;
    for (let X = x0 - 1; X < x0 + w + 1; X += 2) { x.fillStyle = o.snowCol || '#a9b8dc'; const y = gy(X); x.fillRect(X, y, 2.3, h - y); }
    const slot = 34, i0 = Math.floor((x0 - 60) / slot), i1 = Math.ceil((x0 + w + 60) / slot);
    for (let i = i0; i <= i1; i++) {
      const hs = G.hash(i, seed);
      const X = i * slot + G.hash(i, seed + 1) * 10;
      if (hs < 0.035 && o.church !== false) {
        // church
        const bw = 40, bh = 30, base = gy(X) + 3;
        x.fillStyle = '#d8dae6'; x.fillRect(X - bw / 2, base - bh, bw, bh);
        x.fillStyle = '#3a3040'; x.beginPath(); x.moveTo(X - bw / 2 - 3, base - bh); x.lineTo(X, base - bh - 18); x.lineTo(X + bw / 2 + 3, base - bh); x.fill();
        x.fillStyle = '#e8eef8'; x.fillRect(X - 6, base - bh - 34, 12, 34);
        x.fillStyle = '#3a3040'; x.beginPath(); x.moveTo(X - 8, base - bh - 34); x.lineTo(X, base - bh - 62); x.lineTo(X + 8, base - bh - 34); x.fill();
        x.fillStyle = '#ffd98a'; for (const dx of [-12, 0, 12]) x.fillRect(X + dx - 2, base - bh + 8, 4, 10);
        x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.5; x.drawImage(A.spr.warm, X - 30, base - bh - 10, 60, 40); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
        continue;
      }
      if (hs < 0.22) continue;
      const hw = 18 + G.hash(i, seed + 2) * 14, hh = 13 + G.hash(i, seed + 3) * 9;
      A.house(x, X, gy(X) + 3, hw, hh, i * 31 + seed, { dim: o.dim || 0.15 });
      if (G.hash(i, seed + 4) < 0.3) {
        // a street light
        const lx = X + hw * 0.7, lb = gy(lx) + 3;
        x.fillStyle = '#2a2a38'; x.fillRect(lx, lb - 22, 1.2, 22);
        x.globalCompositeOperation = 'lighter'; x.drawImage(A.spr.warm, lx - 9, lb - 31, 18, 18); x.globalCompositeOperation = 'source-over';
      }
    }
  };

  // spectators: rows of people in knitted sweaters and hats, some with flags and cowbells. frame 1 = cheering.
  const SWEATER = ['#b8202e', '#1f3f8a', '#f2efe6', '#2a6a3a', '#c88a1a', '#5a2a6a', '#2a2a3a', '#8a1a2a', '#1a5a8a'];
  const HAT = ['#d22a3a', '#f2f2f2', '#1f3f9a', '#2a8a3a', '#e8b020', '#d22a3a', '#ffffff'];
  const SKIN = ['#f0c8a8', '#e8b898', '#d8a080', '#f4d4b8', '#c88a6a'];
  A.paintCrowd = function (x, x0, w, h, o, frame) {
    o = o || {};
    const seed = o.seed || 77, rows = o.rows || 4, light = o.light == null ? 1 : o.light;
    // the stand: wooden steps
    if (o.stand !== false) {
      for (let r = 0; r < rows; r++) {
        const y = h * (0.25 + r * (0.75 / rows));
        x.fillStyle = shade('#5a3a28', -0.45 + r * 0.08); x.fillRect(x0, y, w, h * 0.75 / rows);
        x.fillStyle = shade('#e8eef8', -0.5 + r * 0.1); x.fillRect(x0, y, w, 2);
      }
    }
    for (let r = 0; r < rows; r++) {
      const rowY = h * (0.25 + (r + 0.75) * (0.75 / rows)), sc = (h / rows) * 0.95 * (0.85 + r * 0.05), dim = (rows - 1 - r) * 0.12 * light;
      const sp = sc * 0.42, i0 = Math.floor((x0 - sc) / sp), i1 = Math.ceil((x0 + w + sc) / sp);
      for (let i = i0; i <= i1; i++) {
        const hs = G.hash(i, seed + r * 101);
        if (hs < 0.06) continue;
        const X = i * sp + (G.hash(i, seed + r * 7 + 3) - 0.5) * sp * 0.5;
        const cheer = frame === 1 && G.hash(i, seed + r + 55) < 0.6;
        const jump = cheer ? sc * 0.06 : 0;
        person(x, X, rowY - jump, sc, (i * 131 + r * 17 + seed) | 0, dim, cheer);
      }
    }
  };
  function person(x, X, base, s, seed, dim, cheer) {
    const r = G.RNG(seed);
    const sw = SWEATER[Math.floor(r() * SWEATER.length)], hat = HAT[Math.floor(r() * HAT.length)], skin = SKIN[Math.floor(r() * SKIN.length)];
    const bw = s * (0.3 + r() * 0.06), bh = s * 0.42, hr = s * 0.11;
    const by = base - bh, cx = X;
    const D = (c) => shade(c, -dim);
    // arms up when cheering (some wave a flag)
    const flag = r() < 0.18, bell = !flag && r() < 0.1;
    if (cheer) {
      x.fillStyle = D(sw);
      x.fillRect(cx - bw * 0.62, by - s * 0.2, s * 0.08, s * 0.3); x.fillRect(cx + bw * 0.5, by - s * 0.22, s * 0.08, s * 0.32);
      x.fillStyle = D(skin); x.fillRect(cx - bw * 0.62, by - s * 0.24, s * 0.08, s * 0.05); x.fillRect(cx + bw * 0.5, by - s * 0.26, s * 0.08, s * 0.05);
    }
    // body with a knitted yoke
    x.fillStyle = D(sw);
    rr(x, cx - bw / 2, by, bw, bh, s * 0.08); x.fill();
    const yoke = sw === '#f2efe6' ? '#1f3f8a' : '#f2efe6';
    x.fillStyle = D(yoke);
    x.fillRect(cx - bw / 2 + 1, by + s * 0.06, bw - 2, s * 0.06);
    x.fillStyle = D(sw);
    for (let k = 0; k < 5; k++) x.fillRect(cx - bw / 2 + 2 + k * (bw - 4) / 5, by + s * 0.075, s * 0.025, s * 0.025);
    // head and hat with a pompom
    x.fillStyle = D(skin);
    x.beginPath(); x.arc(cx, by - hr * 0.6, hr, 0, TAU); x.fill();
    x.fillStyle = D(hat);
    x.beginPath(); x.arc(cx, by - hr * 0.75, hr * 1.02, Math.PI, TAU); x.fill();
    x.fillRect(cx - hr * 1.05, by - hr * 0.85, hr * 2.1, hr * 0.32);
    x.fillStyle = D(hat === '#f2f2f2' || hat === '#ffffff' ? '#d22a3a' : '#f2f2f2');
    x.fillRect(cx - hr * 1.05, by - hr * 0.72, hr * 2.1, hr * 0.12);
    x.beginPath(); x.arc(cx, by - hr * 1.85, hr * 0.38, 0, TAU); x.fill();
    if (cheer && flag) {
      const fx = cx + bw * 0.55, fy = by - s * 0.55;
      x.fillStyle = '#ddd'; x.fillRect(fx, fy, 1, s * 0.36);
      paintFlag(x, 'no', fx + 1, fy, s * 0.32, s * 0.22);
    } else if (cheer && bell) {
      x.fillStyle = D('#c8a040'); x.beginPath(); x.moveTo(cx - bw * 0.7, by - s * 0.32); x.lineTo(cx - bw * 0.45, by - s * 0.32); x.lineTo(cx - bw * 0.4, by - s * 0.18); x.lineTo(cx - bw * 0.75, by - s * 0.18); x.fill();
    }
  }
  A.person = person;

  // a banner / advertising board with text (cached per text and size)
  A.board = function (text, w, h, bg, fg) {
    return A.prop('board|' + text + '|' + w + '|' + h + '|' + bg, w, h, (x) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, shade(bg, 0.15)); g.addColorStop(1, shade(bg, -0.2));
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(0, 0, w, Math.max(1, h * 0.08));
      x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(0, h - Math.max(1, h * 0.08), w, Math.max(1, h * 0.08));
      let fs = h * 0.56;
      x.font = `900 italic ${fs}px system-ui, Roboto, Arial, sans-serif`;
      const tw = x.measureText(text).width;
      if (tw > w * 0.9) { fs *= (w * 0.9) / tw; x.font = `900 italic ${fs}px system-ui, Roboto, Arial, sans-serif`; }
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = fg || '#ffffff'; x.fillText(text, w / 2, h / 2 + 1);
    });
  };
  A.ADS = [
    ['FROSTHEIM', '#1f3f8a', '#ffffff'], ['MØRKETID STOUT', '#1a1a20', '#e8c070'], ['KJELKENATT', '#2a6a3a', '#ffffff'],
    ['HEIMOVER', '#7a2a1c', '#ffe0b0'], ['NORDLYS', '#183a7a', '#a0ffd0'], ["BOXING DAY '91", '#b3262f', '#ffffff'],
    ['JULELANDSBY', '#8a1a2a', '#fff2c0'], ['VARM KAKAO', '#5a3020', '#ffe8c8'], ['KUBJELLER', '#e8b020', '#2a1a10'],
  ];
})();
