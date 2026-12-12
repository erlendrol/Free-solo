'use strict';
/* Procedural art, painted once into one 4096x2048 atlas (uploaded with mipmaps): road strips, snow banks,
   rails, tunnel walls, trees, poles, lamps, signs, buildings (with their lit windows as separate glow quads),
   landmarks, traffic, effects and a glyph font for the road signs. Sprites carry their size in metres and an
   anchor at the bottom centre. Colours are daylight albedo: the night comes from the lighting. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;
  const FONT = "Roboto, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

  const A = (G.art = { frames: {}, canvas: null, W: 4096, H: 2048 });

  // ---------- packing ----------
  let pk = null;
  function packer(W, H) { return { W, H, x: 2, y: 2, rowH: 0 }; }
  function place(w, h) {
    const P = 4;
    if (pk.x + w + P > pk.W) { pk.x = 2; pk.y += pk.rowH + P; pk.rowH = 0; }
    if (pk.y + h + P > pk.H) throw new Error('atlas full at ' + w + 'x' + h);
    const r = { x: pk.x, y: pk.y };
    pk.x += w + P; pk.rowH = Math.max(pk.rowH, h);
    return r;
  }
  // def(name, w, h, metresW, metresH, paint, extra): queued, then packed tallest first and painted in build()
  let queue = [];
  function def(name, w, h, mw, mh, paint, extra) {
    const k = extra && extra.scale;
    if (k) { const p0 = paint, w0 = w, h0 = h; paint = (c) => { c.scale(k, k); p0(c, w0, h0); }; w *= k; h *= k; }
    w = Math.ceil(w); h = Math.ceil(h);
    const f = Object.assign({ name, w, h, mw, mh, paint }, extra || {});
    queue.push(f);
    A.frames[name] = f;
    return f;
  }
  function packAll() {
    queue.sort((a, b) => b.h - a.h || b.w - a.w);
    let area = 0; for (const f of queue) area += (f.w + 4) * (f.h + 4);
    G.log('atlas: ' + queue.length + ' frames, ' + (area / 1e6).toFixed(2) + ' Mpx; biggest ' + queue.slice(0, 6).map((f) => f.name + ' ' + f.w + 'x' + f.h).join(', '));
    const c = A.ctx;
    for (const f of queue) {
      const r = place(f.w, f.h);
      f.x = r.x; f.y = r.y;
      c.save();
      c.beginPath(); c.rect(r.x, r.y, f.w, f.h); c.clip();
      c.translate(r.x, r.y);
      f.paint(c, f.w, f.h);
      c.restore();
      f.u0 = (r.x + 0.5) / A.W; f.v0 = (r.y + 0.5) / A.H; f.u1 = (r.x + f.w - 0.5) / A.W; f.v1 = (r.y + f.h - 0.5) / A.H;
      if (f.strip) { const vm = (r.y + 8) / A.H; f.v0 = vm; f.v1 = vm; }
      f.flip = { u0: f.u1, v0: f.v0, u1: f.u0, v1: f.v1 };
      delete f.paint;
    }
    queue = [];
  }
  // a strip frame sampled along one row (u across)
  function strip(name, w, paint, extra) {
    return def(name, w, 16, 0, 0, (c, ww, hh) => { for (let y = 0; y < hh; y++) { c.save(); c.translate(0, y); paint(c, ww); c.restore(); } }, Object.assign({ strip: true }, extra || {}));
  }

  // ---------- painting helpers ----------
  const rr = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
  const lg = (c, x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); for (const [o, col] of stops) g.addColorStop(o, col); return g; };
  const rg = (c, x, y, r0, r1, stops) => { const g = c.createRadialGradient(x, y, r0, x, y, r1); for (const [o, col] of stops) g.addColorStop(o, col); return g; };
  const poly = (c, pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
  A.h = { rr, lg, rg, poly };
  function speckle(c, w, h, n, cols, s0, s1, rnd) {
    for (let i = 0; i < n; i++) { c.fillStyle = cols[Math.floor(rnd() * cols.length)]; const s = s0 + rnd() * (s1 - s0); c.fillRect(rnd() * w, rnd() * h, s, s); }
  }
  // a lumpy snow blanket along a top edge (pts: [[x,y],...] left to right)
  function snowCap(c, pts, th, rnd, col) {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1] + th * 0.5);
    for (const [x, y] of pts) c.lineTo(x, y - th * (0.5 + rnd() * 0.6));
    for (let i = pts.length - 1; i >= 0; i--) { const [x, y] = pts[i]; c.lineTo(x, y + th * (0.2 + rnd() * 0.7)); }
    c.closePath();
    c.fillStyle = col || '#f1f5fc'; c.fill();
  }

  // fade the left and right edges of a picture to transparent (mountainsides that must not end in a cut)
  function fadeSides(c, w, h) {
    c.save(); c.globalCompositeOperation = 'destination-out';
    c.fillStyle = lg(c, 0, 0, w * 0.22, 0, [[0, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(0, 0, w * 0.22, h);
    c.fillStyle = lg(c, w, 0, w * 0.78, 0, [[0, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(w * 0.78, 0, w * 0.22, h);
    c.fillStyle = lg(c, 0, h, 0, h * 0.8, [[0, 'rgba(0,0,0,0.6)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(0, h * 0.8, w, h * 0.2);
    c.restore();
  }

  // ---------- the build ----------
  A.build = function () {
    const [cv, ctx] = G.makeCanvas(A.W, A.H);
    A.canvas = cv; A.ctx = ctx; A.frames = {};
    pk = packer(A.W, A.H);
    const R = G.RNG(4242);
    def('white', 8, 8, 0, 0, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); });
    paintRoads(R);
    paintEffects(R);
    paintNature(R);
    paintPoles(R);
    paintSigns(R);
    paintBuildings(R);
    paintLandmarks(R);
    if (A.paintTraffic) A.paintTraffic(def, R);
    paintGlyphs();
    packAll();
    A.used = pk.y + pk.rowH;
    G.log('atlas used ' + A.used + ' of ' + A.H + ' rows');
    return cv;
  };

  // ---------------- road strips, banks, walls ----------------
  function paintRoads(R) {
    // u across the road, left edge to right edge. alpha = glitter (snow) / 1 - wetness (asphalt)
    const lanesStrip = (name, lanes, surf) => strip(name, 512, (c, w) => {
      const hw = lanes * 3.6 / 2 + 0.9, px = (m) => ((m + hw) / (2 * hw)) * w;
      const base = surf === 'wet' ? [42, 45, 52, 0.12] : surf === 'slush' ? [92, 98, 110, 0.35] : [196, 202, 214, 1];
      const track = surf === 'wet' ? [30, 32, 38, 0.05] : surf === 'slush' ? [66, 70, 80, 0.15] : [166, 173, 188, 0.62];
      const mid = surf === 'wet' ? [58, 62, 70, 0.25] : surf === 'slush' ? [118, 124, 136, 0.5] : [206, 210, 220, 1];
      const edge = [205, 212, 226, 1];
      for (let x = 0; x < w; x++) {
        const m = (x / w) * 2 * hw - hw;
        let col = base;
        const fromEdge = hw - Math.abs(m);
        // ruts: two per lane, where the wheels run
        let rut = 0;
        for (let j = 0; j < lanes; j++) {
          const lc = -lanes * 1.8 + 1.8 + j * 3.6;
          for (const o of [-0.8, 0.8]) { const d = Math.abs(m - (lc + o)); rut = Math.max(rut, Math.exp(-(d * d) / 0.09)); }
          const dm = Math.abs(m - lc); if (dm < 0.35) col = mid;
        }
        const r = (a, b, t) => a + (b - a) * t;
        let cc = [r(col[0], track[0], rut), r(col[1], track[1], rut), r(col[2], track[2], rut), r(col[3], track[3], rut)];
        if (fromEdge < 0.6) { const t = G.smooth((0.6 - fromEdge) / 0.6); cc = cc.map((v, k) => r(v, edge[k], t * (surf === 'wet' ? 0.6 : 0.35))); }
        const n = (Math.sin(x * 12.9898) * 43758.5453) % 1;
        const j = (n - 0.5) * 6;
        c.fillStyle = `rgba(${Math.round(cc[0] + j)},${Math.round(cc[1] + j)},${Math.round(cc[2] + j)},${cc[3].toFixed(3)})`;
        c.fillRect(x, 0, 1, 1);
      }
    });
    lanesStrip('r_wet2', 2, 'wet'); lanesStrip('r_wet3', 3, 'wet'); lanesStrip('r_wet4', 4, 'wet');
    lanesStrip('r_slush2', 2, 'slush'); lanesStrip('r_snow2', 2, 'snow'); lanesStrip('r_snow1', 1, 'snow');
    // snow bank: u from the road edge (0) outwards 3.5 m (1): grey plough spill, a bright ridge, a soft shadow
    strip('bank', 256, (c, w) => {
      for (let x = 0; x < w; x++) {
        const t = x / w;
        const ridge = Math.exp(-Math.pow((t - 0.42) / 0.16, 2));
        const spill = Math.exp(-Math.pow(t / 0.12, 2));
        let v = 0.78 + ridge * 0.22 - spill * 0.3 - Math.exp(-Math.pow((t - 0.72) / 0.12, 2)) * 0.12;
        v = G.clamp(v, 0, 1);
        const b = Math.round(v * 255);
        c.fillStyle = `rgba(${Math.round(b * 0.93)},${Math.round(b * 0.96)},${b},1)`;
        c.fillRect(x, 0, 1, 1);
      }
    });
    // painted line: worn at the edges
    strip('paint', 64, (c, w) => { for (let x = 0; x < w; x++) { const t = Math.abs(x / w - 0.5) * 2; c.fillStyle = `rgba(255,255,255,${(t < 0.7 ? 0.25 : 0.25 * (1 - (t - 0.7) / 0.3)).toFixed(3)})`; c.fillRect(x, 0, 1, 1); } });
    // guard rail (u along a 4 m segment, v top -> bottom of a 0.9 m band)
    def('rail', 128, 64, 0, 0, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = lg(c, 0, 4, 0, 30, [[0, '#d9dee6'], [0.35, '#9aa3b0'], [0.55, '#eef2f7'], [1, '#6c7480']]);
      c.fillRect(0, 4, w, 26);
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(0, 2, w, 3);           // snow on top
      c.fillStyle = '#5b626d'; c.fillRect(4, 28, 8, h - 28);                     // post
      c.fillStyle = '#3c424b'; c.fillRect(10, 28, 2, h - 28);
    });
    // wildlife fence: mesh with posts
    def('vilt', 128, 128, 0, 0, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.strokeStyle = 'rgba(70,78,88,0.75)'; c.lineWidth = 1;
      for (let y = 6; y < h; y += 10) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      for (let x = 0; x < w; x += 12) { c.beginPath(); c.moveTo(x, 4); c.lineTo(x, h); c.stroke(); }
      c.fillStyle = '#4a3b2a'; c.fillRect(2, 0, 7, h);
      c.fillStyle = 'rgba(245,248,255,0.95)'; c.fillRect(0, h - 16, w, 16);       // snow drift at the bottom
      c.fillStyle = '#f2f6fc'; c.fillRect(2, 0, 7, 3);
    });
    // wooden fence (three rails)
    def('gjerde', 128, 64, 0, 0, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#5a4532'; c.fillRect(3, 0, 8, h);
      for (const y of [8, 26, 44]) { c.fillStyle = '#6b5240'; c.fillRect(0, y, w, 6); c.fillStyle = '#f4f7fc'; c.fillRect(0, y - 2, w, 2); }
      c.fillStyle = 'rgba(245,248,255,0.95)'; c.fillRect(0, h - 10, w, 10);
    });
    // tunnel: wall (light painted lower part, raw shotcrete above, a cable tray), ceiling, portal concrete
    def('twall', 128, 256, 0, 0, (c, w, h) => {
      const r = G.RNG(31);
      c.fillStyle = '#7d8088'; c.fillRect(0, 0, w, h);
      speckle(c, w, h * 0.55, 900, ['#6c6f77', '#8a8d95', '#5f626a', '#979aa2'], 1, 4, r);
      c.fillStyle = '#d9dcde'; c.fillRect(0, h * 0.55, w, h * 0.45);
      speckle(c, w, h, 300, ['rgba(0,0,0,0.05)', 'rgba(255,255,255,0.06)'], 1, 3, r);
      c.fillStyle = '#3d4148'; c.fillRect(0, h * 0.44, w, 7);
      c.fillStyle = '#b9bcc0'; c.fillRect(0, h * 0.95, w, h * 0.05);
    });
    def('tceil', 128, 128, 0, 0, (c, w, h) => {
      const r = G.RNG(32);
      c.fillStyle = '#5d6068'; c.fillRect(0, 0, w, h);
      speckle(c, w, h, 900, ['#4f525a', '#6a6d75', '#45484f', '#73767e'], 1, 5, r);
    });
    def('rock', 128, 128, 0, 0, (c, w, h) => {
      const r = G.RNG(33);
      c.fillStyle = '#4a4f5a'; c.fillRect(0, 0, w, h);
      speckle(c, w, h, 700, ['#3c414b', '#59606c', '#333842', '#646b78'], 2, 7, r);
      c.fillStyle = 'rgba(240,245,255,0.85)';
      for (let i = 0; i < 14; i++) { const x = r() * w, y = r() * h; c.fillRect(x, y, 6 + r() * 20, 2 + r() * 3); }
    });
  }

  // ---------------- effects ----------------
  function paintEffects(R) {
    def('glow', 128, 128, 0, 0, (c, w, h) => { c.fillStyle = rg(c, 64, 64, 0, 64, [[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,0.55)'], [0.45, 'rgba(255,255,255,0.14)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(0, 0, w, h); });
    def('dot', 32, 32, 0, 0, (c, w, h) => { c.fillStyle = rg(c, 16, 16, 0, 16, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(0, 0, w, h); });
    def('flare', 256, 48, 0, 0, (c, w, h) => {
      c.fillStyle = rg(c, 128, 24, 0, 128, [[0, 'rgba(255,255,255,0.9)'], [0.3, 'rgba(255,255,255,0.2)'], [1, 'rgba(255,255,255,0)']]);
      c.save(); c.scale(1, 0.18); c.fillRect(0, 0, w, h / 0.18); c.restore();
      c.fillStyle = rg(c, 128, 24, 0, 24, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(104, 0, 48, 48);
    });
    def('smoke', 64, 64, 0, 0, (c, w, h) => {
      const r = G.RNG(5);
      for (let i = 0; i < 9; i++) { const x = 18 + r() * 28, y = 18 + r() * 28, s = 10 + r() * 14; c.fillStyle = rg(c, x, y, 0, s, [[0, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(0, 0, w, h); }
    });
    // light falling from a street lamp through snowy air (additive)
    def('cone', 128, 256, 0, 0, (c, w, h) => {
      for (let y = 0; y < h; y++) {
        const t = y / h, half = 6 + t * 56, a = 0.22 * (1 - t) * (1 - t) + 0.03;
        const g = c.createLinearGradient(64 - half, 0, 64 + half, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a.toFixed(3)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(64 - half, y, half * 2, 1);
      }
    });
    // headlight beams in the air: a soft wedge, bright at the bottom
    def('beam', 256, 256, 0, 0, (c, w, h) => {
      for (let y = 0; y < h; y++) {
        const t = 1 - y / h, half = 20 + t * 108, a = 0.16 * Math.pow(1 - t, 1.6) + 0.015;
        const g = c.createLinearGradient(128 - half, 0, 128 + half, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a.toFixed(3)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(128 - half, y, half * 2, 1);
      }
    });
    def('shadow', 128, 48, 0, 0, (c, w, h) => { c.save(); c.scale(1, 0.375); c.fillStyle = rg(c, 64, 64, 10, 64, [[0, 'rgba(0,0,0,0.85)'], [0.6, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(0, 0, 128, 128); c.restore(); });
    def('vignette', 256, 256, 0, 0, (c, w, h) => { c.fillStyle = rg(c, 128, 128, 70, 182, [[0, 'rgba(0,0,0,0)'], [0.6, 'rgba(0,0,0,0.25)'], [1, 'rgba(0,0,0,0.7)']]); c.fillRect(0, 0, w, h); });
    def('streak', 16, 64, 0, 0, (c, w, h) => { c.fillStyle = lg(c, 0, 0, 0, h, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(4, 0, 8, h); c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(0, 0, w, h); c.clearRect(0, 0, 3, h); c.clearRect(13, 0, 3, h); });
    // a snow cloud from the plough
    def('drift', 128, 64, 0, 0, (c, w, h) => {
      const r = G.RNG(9);
      for (let i = 0; i < 26; i++) { const x = 34 + r() * 60, y = 22 + r() * 20, s = 6 + r() * 10; c.fillStyle = rg(c, x, y, 0, s, [[0, 'rgba(255,255,255,0.28)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(0, 0, w, h); }
    });
    def('window', 32, 32, 0, 0, (c, w, h) => { c.fillStyle = rg(c, 16, 16, 2, 16, [[0, 'rgba(255,214,140,1)'], [0.45, 'rgba(255,190,110,0.85)'], [1, 'rgba(255,170,90,0)']]); c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,226,170,1)'; c.fillRect(8, 8, 16, 16); });
  }

  // ---------------- nature ----------------
  function spruce(c, w, h, seed, opts) {
    const r = G.RNG(seed);
    const cx = w / 2, base = h - 6, top = 6;
    const tiers = opts.tiers || 13;
    c.fillStyle = '#3a2a1e'; c.fillRect(cx - w * 0.025, base - h * 0.08, w * 0.05, h * 0.08);
    // the green, tier by tier from the bottom
    for (let i = 0; i < tiers; i++) {
      const t0 = i / tiers, t1 = (i + 1.35) / tiers;
      const yb = base - h * 0.06 - (base - top - h * 0.06) * t0;
      const yt = base - h * 0.06 - (base - top - h * 0.06) * Math.min(1, t1);
      const half = (w * 0.48) * Math.pow(1 - t0, 1.05) * (0.86 + r() * 0.2);
      const pts = [[cx, yt]];
      const n = 7;
      for (let k = 0; k <= n; k++) { const s = k / n; pts.push([cx + half * s * (1 + (r() - 0.5) * 0.2), yt + (yb - yt) * (0.35 + s * 0.65) + (r() - 0.5) * 6]); }
      for (let k = n; k >= 0; k--) { const s = k / n; pts.push([cx - half * s * (1 + (r() - 0.5) * 0.2), yt + (yb - yt) * (0.35 + s * 0.65) + (r() - 0.5) * 6]); }
      poly(c, pts);
      const g = (16 + r() * 10) | 0;
      c.fillStyle = `rgb(${g * 0.55 | 0},${g + 14},${g + 4})`; c.fill();
      // snow on the upper side of the tier
      if (opts.snow) {
        c.beginPath();
        c.moveTo(cx, yt - 2);
        for (let k = 0; k <= n; k++) { const s = k / n; c.lineTo(cx + half * s * 0.92, yt + (yb - yt) * (0.3 + s * 0.6) - 3 - r() * 4); }
        for (let k = n; k >= 0; k--) { const s = k / n; c.lineTo(cx + half * s * 0.86, yt + (yb - yt) * (0.36 + s * 0.6) + 2 + r() * 5); }
        c.closePath();
        c.fillStyle = 'rgba(236,242,252,0.96)'; c.fill();
        c.beginPath();
        c.moveTo(cx, yt - 2);
        for (let k = 0; k <= n; k++) { const s = k / n; c.lineTo(cx - half * s * 0.92, yt + (yb - yt) * (0.3 + s * 0.6) - 3 - r() * 4); }
        for (let k = n; k >= 0; k--) { const s = k / n; c.lineTo(cx - half * s * 0.86, yt + (yb - yt) * (0.36 + s * 0.6) + 2 + r() * 5); }
        c.closePath();
        c.fillStyle = 'rgba(214,224,242,0.96)'; c.fill();
      }
    }
    // the tip
    c.fillStyle = '#16241c'; c.fillRect(cx - 1.5, top - 2, 3, h * 0.06);
    c.fillStyle = '#eef3fb'; c.fillRect(cx - 2, top - 3, 4, 4);
    // a snow mound at the foot
    c.fillStyle = rg(c, cx, base + 4, 2, w * 0.4, [[0, 'rgba(240,245,253,1)'], [0.8, 'rgba(240,245,253,0.9)'], [1, 'rgba(240,245,253,0)']]);
    c.save(); c.scale(1, 0.25); c.beginPath(); c.arc(cx, (base + 4) / 0.25, w * 0.4, 0, TAU); c.fill(); c.restore();
  }
  function paintNature(R) {
    def('gran', 256, 512, 5.2, 10.4, (c, w, h) => spruce(c, w, h, 11, { snow: true, tiers: 14 }));
    def('gran2', 220, 470, 4.4, 9.4, (c, w, h) => spruce(c, w, h, 12, { snow: true, tiers: 12 }));
    def('gran3', 200, 512, 3.6, 9.2, (c, w, h) => spruce(c, w, h, 13, { snow: false, tiers: 15 }));
    def('bjork', 200, 400, 4.6, 9.2, (c, w, h) => {
      const r = G.RNG(21), cx = w / 2;
      c.strokeStyle = '#2b2a2c'; c.lineCap = 'round';
      const branch = (x, y, a, len, wd, d) => {
        if (d > 5 || len < 6) return;
        const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
        c.lineWidth = wd; c.strokeStyle = d < 2 ? '#d9d6cf' : '#3b3436'; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
        if (d >= 2 && r() < 0.6) { c.fillStyle = 'rgba(240,245,252,0.9)'; c.fillRect(x2 - 2, y2 - 2, 4, 2); }
        const n = 2 + (r() < 0.4 ? 1 : 0);
        for (let i = 0; i < n; i++) branch(x2, y2, a + (r() - 0.5) * 1.1, len * (0.62 + r() * 0.15), wd * 0.65, d + 1);
      };
      for (let i = 0; i < 5; i++) branch(cx, h * (0.36 + i * 0.09), -Math.PI / 2 + (r() - 0.5) * 1.6, 60 + r() * 30, 3.5, 1);
      c.fillStyle = '#e6e3dc'; c.fillRect(cx - 6, h * 0.25, 12, h * 0.73);
      for (let i = 0; i < 16; i++) { c.fillStyle = '#2a2628'; c.fillRect(cx - 6 + r() * 6, h * (0.28 + r() * 0.68), 4 + r() * 6, 2 + r() * 3); }
      c.fillStyle = 'rgba(240,245,253,0.95)'; c.fillRect(cx - 14, h - 8, 28, 8);
    });
    def('kratt', 160, 96, 2.4, 1.4, (c, w, h) => {
      const r = G.RNG(22);
      for (let i = 0; i < 60; i++) { const x = 20 + r() * 120, y = 20 + r() * 64; c.strokeStyle = 'rgba(60,44,40,0.9)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, h - 6); c.lineTo(x + (r() - 0.5) * 30, y); c.stroke(); }
      c.fillStyle = 'rgba(238,243,252,0.97)'; c.beginPath(); c.ellipse(80, h - 6, 74, 18, 0, Math.PI, TAU); c.fill(); c.fillRect(6, h - 7, 148, 7);
    });
    def('stein', 160, 110, 2.6, 1.6, (c, w, h) => {
      c.fillStyle = '#4a4e58'; poly(c, [[10, h - 4], [24, 40], [62, 16], [110, 22], [150, 60], [154, h - 4]]); c.fill();
      c.fillStyle = '#5d636e'; poly(c, [[24, 40], [62, 16], [80, 48], [40, 70]]); c.fill();
      snowCap(c, [[20, 46], [44, 26], [62, 18], [90, 18], [112, 24], [140, 50]], 10, G.RNG(5));
      c.fillStyle = 'rgba(238,243,252,0.97)'; c.fillRect(0, h - 10, w, 10);
    });
    def('varde', 90, 130, 1.2, 1.8, (c, w, h) => {
      const r = G.RNG(23);
      for (let i = 0; i < 9; i++) { const y = h - 10 - i * 12, ww = 70 - i * 6; c.fillStyle = i % 2 ? '#575c66' : '#4b505a'; rr(c, 45 - ww / 2 + (r() - 0.5) * 6, y - 13, ww, 14, 5); c.fill(); c.fillStyle = 'rgba(240,245,253,0.9)'; c.fillRect(45 - ww / 2 + 4, y - 14, ww - 8, 3); }
    });
    def('berg', 512, 384, 14, 10.5, (c, w, h) => {
      const r = G.RNG(24);
      c.fillStyle = '#3e434d'; poly(c, [[0, h], [20, 120], [90, 40], [190, 10], [300, 30], [420, 20], [500, 90], [512, h]]); c.fill();
      for (let i = 0; i < 40; i++) { c.fillStyle = r() < 0.5 ? '#343943' : '#4a505b'; const x = r() * w, y = 40 + r() * (h - 60); poly(c, [[x, y], [x + 30 + r() * 50, y + 10], [x + 20, y + 60 + r() * 60], [x - 10, y + 40]]); c.fill(); }
      c.fillStyle = 'rgba(236,242,252,0.95)';
      for (let i = 0; i < 26; i++) { const x = r() * w, y = 30 + r() * (h - 80); c.fillRect(x, y, 20 + r() * 60, 3 + r() * 5); }
      // icicles / frozen seep
      for (let i = 0; i < 12; i++) { const x = 30 + r() * (w - 60), y = 60 + r() * 200; c.fillStyle = 'rgba(190,220,245,0.7)'; c.fillRect(x, y, 3 + r() * 5, 30 + r() * 70); }
      c.fillStyle = 'rgba(240,245,253,1)'; c.fillRect(0, h - 26, w, 26);
    }, { scale: 0.78 });
    // a snowy hill with a forest edge, for the top of tunnel mouths
    def('hill', 512, 200, 100, 40, (c, w, h) => {
      const r = G.RNG(27);
      c.fillStyle = '#c9d3e3';
      c.beginPath(); c.moveTo(0, h); c.lineTo(0, 120);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, 90 - Math.sin((x / w) * Math.PI) * 60 + Math.sin(x * 0.05) * 6);
      c.lineTo(w, h); c.closePath(); c.fill();
      // spruces along the ridge
      for (let x = 6; x < w; x += 7 + r() * 8) {
        const y = 90 - Math.sin((x / w) * Math.PI) * 60 + Math.sin(x * 0.05) * 6, th = 18 + r() * 26;
        c.fillStyle = '#1b2b26'; poly(c, [[x - th * 0.22, y + 6], [x, y - th], [x + th * 0.22, y + 6]]); c.fill();
        c.fillStyle = 'rgba(236,242,252,0.9)'; poly(c, [[x - th * 0.12, y - th * 0.45], [x, y - th], [x + th * 0.12, y - th * 0.45]]); c.fill();
      }
      c.fillStyle = 'rgba(120,130,150,0.35)'; for (let i = 0; i < 40; i++) c.fillRect(r() * w, 100 + r() * 90, 20 + r() * 50, 3);
      fadeSides(c, w, h);
    });
    def('moskus', 128, 96, 2.3, 1.7, (c, w, h) => {
      c.fillStyle = '#2b2118';
      c.beginPath(); c.ellipse(66, 52, 46, 26, 0, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(28, 58, 18, 16, 0.3, 0, TAU); c.fill();
      c.fillStyle = '#3a2d22'; c.beginPath(); c.ellipse(70, 40, 40, 14, 0, Math.PI, TAU); c.fill();
      c.fillStyle = '#d8cfbf'; c.beginPath(); c.ellipse(22, 50, 9, 4, -0.4, 0, TAU); c.fill();       // horn
      c.fillStyle = '#231a12';
      for (const x of [34, 52, 84, 100]) c.fillRect(x, 70, 7, 22);
      // long skirt of hair
      for (let i = 0; i < 40; i++) { c.fillRect(24 + i * 2.2, 62 + Math.sin(i) * 3, 2.2, 16 + (i % 3) * 3); }
      c.fillStyle = 'rgba(240,245,253,0.92)'; c.beginPath(); c.ellipse(68, 30, 30, 6, 0, Math.PI, TAU); c.fill();
      c.fillStyle = 'rgba(240,245,253,1)'; c.fillRect(0, h - 6, w, 6);
    });
    def('tommer', 256, 110, 7, 3, (c, w, h) => {
      const r = G.RNG(25);
      for (let row = 0; row < 4; row++) for (let i = 0; i < 9 - row; i++) {
        const x = 24 + i * 24 + row * 12, y = h - 18 - row * 21;
        c.fillStyle = '#6b4c33'; c.beginPath(); c.arc(x, y, 11, 0, TAU); c.fill();
        c.fillStyle = '#c69a6a'; c.beginPath(); c.arc(x, y, 8.5, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(120,80,50,0.6)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 4, 0, TAU); c.stroke();
      }
      snowCap(c, [[30, 34], [80, 26], [130, 24], [180, 28], [230, 40]], 8, r);
      c.fillStyle = '#f0f5fd'; c.fillRect(0, h - 8, w, 8);
    });
  }

  // ---------------- poles, lamps, posts ----------------
  function paintPoles(R) {
    def('stikk', 20, 200, 0.06, 2.3, (c, w, h) => {
      c.fillStyle = lg(c, 6, 0, 14, 0, [[0, '#ff7a2a'], [1, '#c2410f']]); c.fillRect(7, 0, 6, h - 4);
      c.fillStyle = '#e4e8ef'; c.fillRect(7, 18, 6, 10); c.fillRect(7, 36, 6, 6);
      c.fillStyle = '#f2f6fc'; c.fillRect(4, h - 8, 12, 8);
    });
    def('stikk_r', 20, 200, 0.06, 2.3, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(7, 18, 6, 10); c.fillRect(7, 36, 6, 6); });
    def('stolpe', 32, 110, 0.12, 1.1, (c, w, h) => {
      c.fillStyle = '#e8ebef'; rr(c, 9, 4, 14, h - 8, 3); c.fill();
      c.fillStyle = '#1b1d22'; c.fillRect(9, 6, 14, 18);
      c.fillStyle = '#f2f6fc'; c.fillRect(6, h - 10, 20, 10);
    });
    def('stolpe_r', 32, 110, 0.12, 1.1, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(13, 10, 6, 10); });
    // street lamp: pole on the right, arm reaching left over the road; lamp head emissive separately
    const lampPaint = (c, w, h, both) => {
      const px = both ? w / 2 : w - 18;
      c.fillStyle = lg(c, px - 5, 0, px + 5, 0, [[0, '#8b939e'], [0.5, '#c7ced8'], [1, '#6d7480']]);
      c.fillRect(px - 5, 18, 10, h - 18);
      const arm = (dir) => {
        c.strokeStyle = '#9aa2ad'; c.lineWidth = 6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(px, 40); c.quadraticCurveTo(px, 14, px + dir * 50, 14); c.lineTo(px + dir * (both ? w / 2 - 30 : w - 60), 14); c.stroke();
        const hx = px + dir * (both ? w / 2 - 34 : w - 64);
        c.fillStyle = '#5a6069'; rr(c, hx - 26, 6, 52, 14, 6); c.fill();
        c.fillStyle = 'rgba(240,245,252,0.9)'; c.fillRect(hx - 24, 4, 48, 3);
      };
      if (both) { arm(-1); arm(1); } else arm(-1);
      c.fillStyle = '#f2f6fc'; c.fillRect(px - 10, h - 8, 20, 8);
    };
    def('lamp', 300, 480, 6.2, 10, (c, w, h) => lampPaint(c, w, h, false), { head: [[(300 - 18 - (300 - 64)) / 300, 20 / 480]] });
    def('lamp2', 480, 480, 10, 10, (c, w, h) => lampPaint(c, w, h, true), { head: [[(240 - (240 - 34)) / 480, 20 / 480], [(240 + 240 - 34) / 480, 20 / 480]] });
    def('lamphead', 64, 24, 0, 0, (c, w, h) => { c.fillStyle = rg(c, 32, 10, 2, 30, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,240,220,0.9)'], [1, 'rgba(255,220,180,0)']]); c.fillRect(0, 0, w, h); });
    def('tlamp', 96, 24, 1.4, 0.32, (c, w, h) => { c.fillStyle = '#3a3d44'; rr(c, 2, 2, w - 4, h - 4, 6); c.fill(); c.fillStyle = '#ffffff'; rr(c, 8, 8, w - 16, h - 14, 4); c.fill(); });
    def('nisje', 96, 96, 1.4, 1.4, (c, w, h) => {
      c.fillStyle = '#1d7a3a'; rr(c, 8, 8, w - 16, 42, 4); c.fill();
      c.fillStyle = '#ffffff'; c.font = `900 28px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SOS', w / 2, 30);
      c.fillStyle = '#2f5fae'; rr(c, 24, 56, w - 48, 30, 3); c.fill(); c.fillStyle = '#fff'; c.fillRect(44, 62, 8, 18); c.fillRect(40, 66, 16, 4);
    });
  }

  // ---------------- signs ----------------
  function paintSigns(R) {
    const post = (c, x, y0, y1) => { c.fillStyle = '#8b939e'; c.fillRect(x - 3, y0, 6, y1 - y0); c.fillStyle = '#c5ccd6'; c.fillRect(x - 1, y0, 2, y1 - y0); };
    def('elgskilt', 150, 260, 1.15, 2.9, (c, w, h) => {
      post(c, 75, 110, h - 4);
      c.fillStyle = '#d41f1f'; poly(c, [[75, 6], [146, 128], [4, 128]]); c.fill();
      c.fillStyle = '#f6c51b'; poly(c, [[75, 26], [128, 118], [22, 118]]); c.fill();
      c.fillStyle = '#141414';
      // a moose, simplified: body, head with antlers, legs
      c.beginPath(); c.ellipse(70, 92, 22, 10, 0, 0, TAU); c.fill();
      c.fillRect(52, 96, 4, 18); c.fillRect(60, 98, 4, 16); c.fillRect(78, 98, 4, 16); c.fillRect(86, 96, 4, 18);
      c.beginPath(); c.moveTo(88, 86); c.lineTo(100, 74); c.lineTo(106, 80); c.lineTo(96, 92); c.closePath(); c.fill();
      c.fillRect(96, 64, 3, 10); c.fillRect(100, 62, 3, 9); c.fillRect(104, 66, 3, 8);
      c.fillStyle = 'rgba(240,245,253,0.95)'; c.fillRect(60, 4, 30, 6); c.fillRect(66, h - 8, 18, 8);
    });
    def('fartsskilt', 110, 240, 0.85, 2.6, (c, w, h) => {
      post(c, 55, 100, h - 4);
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(55, 55, 50, 0, TAU); c.fill();
      c.strokeStyle = '#d41f1f'; c.lineWidth = 11; c.beginPath(); c.arc(55, 55, 43, 0, TAU); c.stroke();
      c.fillStyle = '#111'; c.font = `800 38px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('80', 55, 57);
      c.fillStyle = 'rgba(240,245,253,0.95)'; c.fillRect(40, 4, 30, 5);
    });
    def('tunnelskilt', 150, 250, 1.1, 2.6, (c, w, h) => {
      post(c, 75, 120, h - 4);
      c.fillStyle = '#ffffff'; rr(c, 4, 4, 142, 120, 8); c.fill();
      c.fillStyle = '#1f4fa3'; rr(c, 10, 10, 130, 108, 5); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(30, 100); c.lineTo(30, 56); c.arc(75, 56, 45, Math.PI, 0); c.lineTo(120, 100); c.closePath(); c.fill();
      c.fillStyle = '#1f4fa3'; c.beginPath(); c.moveTo(46, 100); c.lineTo(46, 62); c.arc(75, 62, 29, Math.PI, 0); c.lineTo(104, 100); c.closePath(); c.fill();
      c.fillStyle = '#ffffff'; c.fillRect(73, 74, 4, 8); c.fillRect(73, 88, 4, 8);
    });
    // blank boards for text signs (glyph text drawn on top in the renderer)
    def('signblue', 64, 64, 0, 0, (c, w, h) => { c.fillStyle = '#ffffff'; rr(c, 0, 0, w, h, 6); c.fill(); c.fillStyle = '#1d4c9c'; rr(c, 3, 3, w - 6, h - 6, 4); c.fill(); });
    def('signgreen', 64, 64, 0, 0, (c, w, h) => { c.fillStyle = '#ffffff'; rr(c, 0, 0, w, h, 6); c.fill(); c.fillStyle = '#1b6e3c'; rr(c, 3, 3, w - 6, h - 6, 4); c.fill(); });
    def('signpost', 16, 128, 0, 0, (c, w, h) => { c.fillStyle = '#8b939e'; c.fillRect(4, 0, 8, h); c.fillStyle = '#c5ccd6'; c.fillRect(6, 0, 2, h); });
    def('shieldE', 96, 64, 0, 0, (c, w, h) => { c.fillStyle = '#ffffff'; rr(c, 0, 0, w, h, 8); c.fill(); c.fillStyle = '#1b7a3e'; rr(c, 4, 4, w - 8, h - 8, 6); c.fill(); c.fillStyle = '#fff'; c.font = `800 40px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('E6', w / 2, h / 2 + 2); });
    def('shield3', 64, 64, 0, 0, (c, w, h) => { c.fillStyle = '#ffffff'; rr(c, 0, 0, w, h, 8); c.fill(); c.fillStyle = '#1b7a3e'; rr(c, 4, 4, w - 8, h - 8, 6); c.fill(); c.fillStyle = '#fff'; c.font = `800 42px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('3', w / 2, h / 2 + 2); });
    def('arrowL', 64, 64, 0, 0, (c, w, h) => { c.fillStyle = '#fff'; poly(c, [[8, 8], [40, 8], [30, 18], [58, 46], [46, 58], [18, 30], [8, 40]]); c.fill(); });
    def('arrowR', 64, 64, 0, 0, (c, w, h) => { c.fillStyle = '#fff'; poly(c, [[56, 8], [24, 8], [34, 18], [6, 46], [18, 58], [46, 30], [56, 40]]); c.fill(); });
    def('pute', 192, 140, 2.2, 1.6, (c, w, h) => {
      c.fillStyle = '#1a1a1a'; rr(c, 6, 20, w - 12, h - 36, 8); c.fill();
      c.save(); rr(c, 14, 28, w - 28, h - 52, 4); c.clip();
      for (let i = -6; i < 12; i++) { c.fillStyle = '#f4c21a'; poly(c, [[i * 28, 28], [i * 28 + 14, 28], [i * 28 + 14 + 60, h], [i * 28 + 60, h]]); c.fill(); }
      c.restore();
      c.fillStyle = 'rgba(240,245,253,0.95)'; rr(c, 8, 14, w - 16, 9, 4); c.fill(); c.fillRect(0, h - 12, w, 12);
    });
    def('chevron', 128, 110, 1.4, 1.2, (c, w, h) => {
      c.fillStyle = '#1d4c9c'; rr(c, 4, 4, w - 8, 66, 5); c.fill();
      c.fillStyle = '#fff'; poly(c, [[30, 37], [50, 14], [62, 14], [44, 37], [62, 60], [50, 60]]); c.fill(); poly(c, [[98, 37], [78, 14], [66, 14], [84, 37], [66, 60], [78, 60]]); c.fill();
      c.fillStyle = '#8b939e'; c.fillRect(60, 70, 8, h - 70);
    });
    // billboards with friendly faces (painted once): stout, football, pinball, sledding
    const board = (name, paint) => def(name, 384, 260, 7.4, 5.0, (c, w, h) => {
      c.fillStyle = '#4b525c'; c.fillRect(70, 180, 10, h - 180); c.fillRect(w - 80, 180, 10, h - 180);
      c.save(); rr(c, 6, 6, w - 12, 176, 4); c.clip(); paint(c, w - 12, 176); c.restore();
      c.strokeStyle = '#2a2f36'; c.lineWidth = 6; rr(c, 6, 6, w - 12, 176, 4); c.stroke();
      c.fillStyle = 'rgba(240,245,253,0.95)'; c.fillRect(4, 2, w - 8, 6); c.fillRect(60, h - 8, 30, 8); c.fillRect(w - 90, h - 8, 30, 8);
    });
    board('board0', (c, w, h) => {
      c.translate(6, 6);
      c.fillStyle = lg(c, 0, 0, 0, h, [[0, '#120d0a'], [1, '#2a1a10']]); c.fillRect(0, 0, w, h);
      c.fillStyle = rg(c, 70, 88, 4, 70, [[0, 'rgba(255,200,120,0.95)'], [0.35, 'rgba(230,140,60,0.6)'], [1, 'rgba(230,140,60,0)']]); c.fillRect(0, 0, 160, h);
      c.fillStyle = '#0b0705'; c.beginPath(); c.arc(70, 88, 34, 0, TAU); c.fill();
      c.fillStyle = '#f0d9a8'; c.beginPath(); c.arc(86, 80, 30, 0, TAU); c.fill(); c.fillStyle = '#0b0705'; c.beginPath(); c.arc(96, 74, 28, 0, TAU); c.fill();
      c.fillStyle = '#e8c88a'; c.font = `900 40px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('MØRKETID', 140, 78);
      c.fillStyle = '#c4a56e'; c.font = `700 19px ${FONT}`; c.fillText('IMPERIAL STOUT', 142, 106);
      c.fillStyle = '#8a7350'; c.font = `600 14px ${FONT}`; c.fillText('HJEMMEBRYGGET · 10,5 %', 142, 132);
    });
    board('board1', (c, w, h) => {
      c.translate(6, 6);
      c.fillStyle = lg(c, 0, 0, 0, h, [[0, '#1d3d1d'], [1, '#2f6a2a']]); c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,0.12)'; for (let i = 0; i < 6; i++) c.fillRect(i * 64, 0, 32, h);
      c.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 40; i++) c.fillRect((i * 97) % w, (i * 53) % h, 3, 3);
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(300, 110, 30, 0, TAU); c.fill();
      c.fillStyle = '#111'; for (const [x, y] of [[300, 110], [284, 96], [316, 98], [290, 128], [314, 126]]) { c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fill(); }
      c.fillStyle = '#ffe14d'; c.font = `900 italic 44px ${FONT}`; c.textAlign = 'left'; c.fillText("BOXING DAY", 18, 66);
      c.fillStyle = '#ffffff'; c.font = `900 italic 58px ${FONT}`; c.fillText("'91", 20, 128);
      c.fillStyle = '#cfe9c8'; c.font = `700 14px ${FONT}`; c.fillText('SNØFOTBALL · AMIGA-STIL', 20, 156);
    });
    board('board2', (c, w, h) => {
      c.translate(6, 6);
      c.fillStyle = lg(c, 0, 0, 0, h, [[0, '#050a22'], [1, '#14204a']]); c.fillRect(0, 0, w, h);
      for (let i = 0; i < 5; i++) { c.fillStyle = `rgba(${80 + i * 20},255,${170 - i * 10},${0.18 - i * 0.02})`; c.beginPath(); c.ellipse(190, 40 + i * 8, 220 - i * 20, 26, -0.08, 0, TAU); c.fill(); }
      c.fillStyle = '#e8f7ff'; c.font = `900 56px ${FONT}`; c.textAlign = 'center'; c.fillText('NORDLYS', w / 2, 104);
      c.fillStyle = '#ff4d6d'; c.save(); c.translate(116, 140); c.rotate(-0.4); rr(c, -6, -8, 70, 16, 8); c.fill(); c.restore();
      c.save(); c.translate(256, 140); c.rotate(0.4); rr(c, -64, -8, 70, 16, 8); c.fill(); c.restore();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(190, 132, 9, 0, TAU); c.fill();
      c.fillStyle = '#9fb8ff'; c.font = `700 14px ${FONT}`; c.fillText('JULEPINBALL', w / 2, 168);
    });
    board('board3', (c, w, h) => {
      c.translate(6, 6);
      c.fillStyle = lg(c, 0, 0, 0, h, [[0, '#0a1b3a'], [1, '#3b5c8f']]); c.fillRect(0, 0, w, h);
      c.fillStyle = '#e9f2ff'; poly(c, [[0, h], [0, 120], [140, 80], [w, 150], [w, h]]); c.fill();
      c.fillStyle = '#b23030'; c.save(); c.translate(150, 82); c.rotate(0.12); rr(c, -26, -10, 52, 10, 4); c.fill(); c.fillStyle = '#5b3a24'; c.fillRect(-24, 0, 4, 8); c.fillRect(18, 0, 4, 8);
      c.fillStyle = '#d42b2b'; c.beginPath(); c.arc(0, -20, 10, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-8, -26); c.lineTo(10, -48); c.lineTo(8, -24); c.fill(); c.restore();
      c.fillStyle = '#ffffff'; c.font = `900 italic 46px ${FONT}`; c.textAlign = 'left'; c.fillText('KJELKENATT', 18, 58);
      c.fillStyle = '#28406e'; c.font = `700 15px ${FONT}`; c.fillText('FRA GRÅKALLEN TIL BYEN', 24, 166);
    });
  }

  // ---------------- buildings (lit windows as separate glow quads: f.win = [[x, y, w, h] fractions]) ----------------
  function paintBuildings(R) {
    const wins = [];
    const win = (c, x, y, w, h, list, W, H, lit, frame) => {
      c.fillStyle = frame || '#f2f2ee'; c.fillRect(x - 2, y - 2, w + 4, h + 4);
      c.fillStyle = '#1d222b'; c.fillRect(x, y, w, h);
      c.fillStyle = '#f2f2ee'; c.fillRect(x + w / 2 - 1, y, 2, h); c.fillRect(x, y + h / 2 - 1, w, 2);
      if (lit) list.push([x / W, y / H, w / W, h / H]);
    };
    const roofSnow = (c, pts, th, r) => snowCap(c, pts, th, r);
    // farmhouse: white, two storeys, dark roof under thick snow, a porch lamp
    {
      const list = [];
      def('farmhouse', 340, 260, 12, 9.2, (c, w, h) => {
        const r = G.RNG(41);
        c.fillStyle = '#e9e7e0'; c.fillRect(30, 96, 280, h - 106);
        c.fillStyle = 'rgba(0,0,0,0.06)'; for (let x = 30; x < 310; x += 7) c.fillRect(x, 96, 1, h - 106);
        c.fillStyle = '#3a3c44'; poly(c, [[16, 100], [170, 26], [324, 100]]); c.fill();
        roofSnow(c, [[14, 100], [60, 78], [110, 54], [170, 26], [230, 54], [280, 78], [326, 100]], 12, r);
        c.fillStyle = '#5d4b3b'; c.fillRect(220, 30, 22, 40); c.fillStyle = '#f2f6fc'; c.fillRect(217, 26, 28, 7);
        for (let i = 0; i < 5; i++) win(c, 48 + i * 54, 120, 26, 34, list, w, h, r() < 0.7);
        for (let i = 0; i < 5; i++) if (i !== 2) win(c, 48 + i * 54, 182, 26, 34, list, w, h, r() < 0.75);
        c.fillStyle = '#4a3a2c'; c.fillRect(156, 178, 30, h - 188);
        c.fillStyle = '#f2f6fc'; c.fillRect(0, h - 12, w, 12);
      }, { win: list, porch: [[171 / 340, 168 / 260]] });
    }
    {
      const list = [];
      def('laave', 380, 280, 18, 13, (c, w, h) => {
        const r = G.RNG(42);
        c.fillStyle = '#8e1f1b'; c.fillRect(20, 110, 340, h - 120);
        c.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = 20; x < 360; x += 9) c.fillRect(x, 110, 2, h - 120);
        c.fillStyle = '#eeeeea'; c.fillRect(20, 110, 8, h - 120); c.fillRect(352, 110, 8, h - 120);
        c.fillStyle = '#2f3138'; poly(c, [[6, 114], [60, 50], [190, 20], [320, 50], [374, 114]]); c.fill();
        roofSnow(c, [[4, 114], [60, 50], [120, 34], [190, 20], [260, 34], [320, 50], [376, 114]], 14, r);
        c.fillStyle = '#6e1714'; c.fillRect(150, 160, 80, h - 170);
        c.strokeStyle = '#eeeeea'; c.lineWidth = 4; c.strokeRect(150, 160, 80, h - 170); c.beginPath(); c.moveTo(150, 160); c.lineTo(230, h - 10); c.moveTo(230, 160); c.lineTo(150, h - 10); c.stroke();
        win(c, 60, 140, 26, 22, list, w, h, false); win(c, 300, 140, 26, 22, list, w, h, r() < 0.4);
        c.fillStyle = '#f2f6fc'; c.fillRect(0, h - 12, w, 12);
      }, { win: list, porch: [[190 / 380, 148 / 280]] });
    }
    const house = (name, wall, roof, seed) => {
      const list = [];
      def(name, 260, 220, 9, 7.6, (c, w, h) => {
        const r = G.RNG(seed);
        c.fillStyle = wall; c.fillRect(22, 92, 216, h - 102);
        c.fillStyle = 'rgba(0,0,0,0.07)'; for (let x = 22; x < 238; x += 6) c.fillRect(x, 92, 1, h - 102);
        c.fillStyle = roof; poly(c, [[10, 96], [130, 26], [250, 96]]); c.fill();
        roofSnow(c, [[8, 96], [50, 72], [90, 50], [130, 26], [170, 50], [210, 72], [252, 96]], 11, r);
        c.fillStyle = '#4b4f58'; c.fillRect(170, 36, 16, 34); c.fillStyle = '#f2f6fc'; c.fillRect(167, 32, 22, 6);
        win(c, 40, 118, 30, 34, list, w, h, r() < 0.85); win(c, 190, 118, 30, 34, list, w, h, r() < 0.85);
        win(c, 115, 50 + 30, 28, 22, list, w, h, r() < 0.5);
        c.fillStyle = '#3e3229'; c.fillRect(110, 150, 34, h - 160);
        c.fillStyle = '#2d6a3a'; c.beginPath(); c.arc(127, 160, 9, 0, TAU); c.fill(); c.fillStyle = '#c8302c'; c.fillRect(124, 166, 6, 4);
        c.fillStyle = '#f2f6fc'; c.fillRect(0, h - 12, w, 12);
      }, { win: list, porch: [[127 / 260, 142 / 220]] });
    };
    house('house', '#e3c46a', '#3a3c44', 43);
    house('house2', '#dcdcd6', '#30333a', 44);
    {
      const list = [];
      def('cabin', 220, 170, 7, 5.4, (c, w, h) => {
        const r = G.RNG(45);
        c.fillStyle = '#5a3d27'; c.fillRect(20, 70, 180, h - 80);
        for (let y = 72; y < h - 10; y += 10) { c.fillStyle = '#4a311f'; c.fillRect(20, y, 180, 3); }
        c.fillStyle = '#e9eef7'; poly(c, [[6, 74], [110, 18], [214, 74]]); c.fill();
        roofSnow(c, [[4, 76], [60, 44], [110, 18], [160, 44], [216, 76]], 14, r);
        win(c, 50, 96, 30, 30, list, w, h, true, '#e8e2d2'); win(c, 140, 96, 30, 30, list, w, h, r() < 0.5, '#e8e2d2');
        c.fillStyle = '#f2f6fc'; c.fillRect(0, h - 14, w, 14);
      }, { win: list });
    }
    {
      const list = [];
      def('shop', 320, 170, 14, 7.4, (c, w, h) => {
        c.fillStyle = '#c9c4b8'; c.fillRect(10, 50, 300, h - 60);
        c.fillStyle = '#2b2f37'; c.fillRect(4, 40, 312, 14);
        c.fillStyle = '#f2f6fc'; c.fillRect(2, 36, 316, 6);
        c.fillStyle = '#9b1c22'; c.fillRect(40, 60, 240, 26);
        for (let i = 0; i < 4; i++) { c.fillStyle = '#1d222b'; c.fillRect(24 + i * 74, 96, 58, 54); list.push([(24 + i * 74) / w, 96 / h, 58 / w, 54 / h]); }
        c.fillStyle = '#f2f6fc'; c.fillRect(0, h - 10, w, 10);
      }, { win: list, sign: [40 / 320, 60 / 170, 240 / 320, 26 / 170] });
    }
    const block = (name, floors, cols, wall, seed, mw, mh) => {
      const list = [];
      def(name, 300, 40 + floors * 44, mw, mh, (c, w, h) => {
        const r = G.RNG(seed);
        c.fillStyle = wall; c.fillRect(10, 20, 280, h - 26);
        c.fillStyle = '#2a2d34'; c.fillRect(6, 14, 288, 8); c.fillStyle = '#f2f6fc'; c.fillRect(4, 10, 292, 6);
        for (let f = 0; f < floors; f++) for (let k = 0; k < cols; k++) {
          const x = 24 + k * (256 / cols), y = 32 + f * 44;
          c.fillStyle = '#1d222b'; c.fillRect(x, y, 256 / cols - 14, 26);
          if (r() < 0.55) list.push([x / w, y / h, (256 / cols - 14) / w, 26 / h]);
          c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x - 2, y + 28, 256 / cols - 10, 4);
        }
        c.fillStyle = '#f2f6fc'; c.fillRect(0, h - 8, w, 8);
      }, { win: list });
    };
    block('block', 6, 6, '#9a8e7e', 46, 26, 22);
    block('block2', 9, 5, '#7e8792', 47, 24, 30);
    {
      const list = [];
      def('office', 200, 460, 20, 46, (c, w, h) => {
        const r = G.RNG(48);
        c.fillStyle = '#26303d'; c.fillRect(10, 10, 180, h - 16);
        for (let f = 0; f < 22; f++) for (let k = 0; k < 6; k++) {
          const x = 16 + k * 29, y = 18 + f * 20;
          c.fillStyle = '#18202b'; c.fillRect(x, y, 24, 14);
          if (r() < 0.45) list.push([x / w, y / h, 24 / w, 14 / h]);
        }
        c.fillStyle = '#f2f6fc'; c.fillRect(6, 4, 188, 8);
      }, { win: list });
    }
    {
      const list = [];
      def('hangar', 420, 180, 60, 25, (c, w, h) => {
        c.fillStyle = '#7f8792'; c.beginPath(); c.moveTo(10, h - 10); c.lineTo(10, 70); c.quadraticCurveTo(210, 0, 410, 70); c.lineTo(410, h - 10); c.closePath(); c.fill();
        c.fillStyle = '#f2f6fc'; c.beginPath(); c.moveTo(10, 72); c.quadraticCurveTo(210, 2, 410, 72); c.quadraticCurveTo(210, 18, 10, 80); c.fill();
        c.fillStyle = '#3a4048'; c.fillRect(60, 90, 300, h - 100);
        for (let i = 0; i < 8; i++) list.push([(70 + i * 37) / w, 96 / h, 26 / w, 8 / h]);
      }, { scale: 0.78,  win: list });
    }
    // row houses: tinted wall + untinted roof/trim/windows; the home unit with a star in the window
    {
      const list = [];
      def('rekkehus_w', 300, 240, 10.5, 8.4, (c, w, h) => {
        c.fillStyle = '#f0f0ec'; c.fillRect(14, 96, 272, h - 106);
        c.fillStyle = 'rgba(0,0,0,0.06)'; for (let x = 14; x < 286; x += 6) c.fillRect(x, 96, 1, h - 106);
      });
      def('rekkehus', 300, 240, 10.5, 8.4, (c, w, h) => {
        const r = G.RNG(49);
        c.fillStyle = '#34363e'; poly(c, [[2, 100], [150, 22], [298, 100]]); c.fill();
        snowCap(c, [[0, 100], [50, 74], [100, 48], [150, 22], [200, 48], [250, 74], [300, 100]], 12, r);
        c.fillStyle = '#4a4e57'; c.fillRect(196, 34, 18, 34); c.fillStyle = '#f2f6fc'; c.fillRect(193, 30, 24, 6);
        win(c, 40, 120, 34, 38, list, w, h, true); win(c, 226, 120, 34, 38, list, w, h, true); win(c, 136, 56, 28, 26, list, w, h, true);
        c.fillStyle = '#3e3229'; c.fillRect(128, 150, 40, h - 160);
        c.fillStyle = '#e8e8e2'; c.fillRect(124, 146, 48, 6);
        c.fillStyle = '#f2f6fc'; c.fillRect(0, h - 12, w, 12);
        c.fillStyle = 'rgba(240,245,253,0.9)'; c.fillRect(60, h - 26, 50, 14); c.fillRect(190, h - 22, 60, 10);
      }, { win: list, porch: [[148 / 300, 140 / 240]], chimney: [205 / 300, 30 / 240] });
    }
    {
      const list = [];
      def('hjem', 300, 240, 10.5, 8.4, (c, w, h) => {
        const r = G.RNG(50);
        c.fillStyle = '#c9a35a'; c.fillRect(14, 96, 272, h - 106);
        c.fillStyle = 'rgba(0,0,0,0.07)'; for (let x = 14; x < 286; x += 6) c.fillRect(x, 96, 1, h - 106);
        c.fillStyle = '#34363e'; poly(c, [[2, 100], [150, 22], [298, 100]]); c.fill();
        snowCap(c, [[0, 100], [50, 74], [100, 48], [150, 22], [200, 48], [250, 74], [300, 100]], 12, r);
        c.fillStyle = '#4a4e57'; c.fillRect(196, 34, 18, 34); c.fillStyle = '#f2f6fc'; c.fillRect(193, 30, 24, 6);
        win(c, 40, 120, 34, 38, list, w, h, true); win(c, 226, 120, 34, 38, list, w, h, true); win(c, 136, 56, 28, 26, list, w, h, true);
        c.fillStyle = '#7a2a1c'; c.fillRect(128, 150, 40, h - 160);
        c.fillStyle = '#e8e8e2'; c.fillRect(124, 146, 48, 6);
        // wreath on the door
        c.strokeStyle = '#1f5a2c'; c.lineWidth = 6; c.beginPath(); c.arc(148, 172, 10, 0, TAU); c.stroke();
        c.fillStyle = '#c8302c'; c.fillRect(145, 180, 6, 6);
        c.fillStyle = '#f2f6fc'; c.fillRect(0, h - 12, w, 12);
      }, { win: list, porch: [[148 / 300, 140 / 240]], chimney: [205 / 300, 30 / 240], star: [57 / 300, 128 / 240], candles: [243 / 300, 150 / 240] });
    }
  }

  // ---------------- landmarks ----------------
  function paintLandmarks(R) {
    // Oslo: a row of slim towers with lit windows, the white sloping roof by the water, more towers behind
    {
      const list = [];
      def('skyline', 1024, 300, 420, 120, (c, w, h) => {
        const r = G.RNG(61);
        c.fillStyle = '#10151f';
        for (let i = 0; i < 40; i++) { const x = r() * w, bw = 20 + r() * 50, bh = 30 + r() * 100; c.fillRect(x, h - bh - 20, bw, bh + 20); }
        const towers = [[300, 46, 210], [356, 40, 190], [406, 52, 230], [468, 44, 200], [522, 50, 240], [582, 42, 180], [634, 48, 205]];
        for (const [x, tw, th] of towers) {
          c.fillStyle = '#1a2230'; c.fillRect(x, h - th, tw, th);
          for (let y = h - th + 8; y < h - 20; y += 10) for (let k = 0; k < tw - 8; k += 8) {
            if (r() < 0.42) { c.fillStyle = '#20293a'; c.fillRect(x + 4 + k, y, 6, 6); list.push([(x + 4 + k) / w, y / h, 6 / w, 6 / h]); }
          }
        }
        // the white roof sloping down to the fjord
        c.fillStyle = '#d8dde4'; poly(c, [[110, h - 18], [250, h - 92], [286, h - 92], [290, h - 18]]); c.fill();
        c.fillStyle = '#aeb6c2'; poly(c, [[250, h - 92], [286, h - 92], [290, h - 18], [260, h - 30]]); c.fill();
        for (let k = 0; k < 7; k++) list.push([(160 + k * 16) / w, (h - 46) / h, 10 / w, 14 / h]);
        c.fillStyle = '#0d1119'; c.fillRect(0, h - 20, w, 20);
      }, { scale: 0.78,  win: list, glowWin: 1 });
    }
    {
      const list = [];
      def('skyline2', 1024, 220, 500, 100, (c, w, h) => {
        const r = G.RNG(62);
        c.fillStyle = '#0f141d'; poly(c, [[0, h], [0, 120], [200, 80], [420, 110], [640, 60], [860, 100], [1024, 90], [1024, h]]); c.fill();
        for (let i = 0; i < 260; i++) { const x = r() * w, y = 100 + r() * (h - 110); if (y > 70 + Math.sin(x / 120) * 20) list.push([x / w, y / h, 3 / w, 3 / h]); }
        // a lit ski jump on the hill
        c.strokeStyle = '#2a3140'; c.lineWidth = 6; c.beginPath(); c.moveTo(770, 50); c.lineTo(840, 120); c.stroke();
        for (let k = 0; k < 14; k++) list.push([(770 + k * 5) / w, (50 + k * 5) / h, 3 / w, 3 / h]);
      }, { scale: 0.78,  win: list, glowWin: 1 });
    }
    {
      const list = [];
      def('tower', 160, 420, 14, 38, (c, w, h) => {
        c.fillStyle = '#c5cbd3'; c.fillRect(64, 120, 32, h - 120);
        c.fillStyle = '#9aa2ad'; c.fillRect(64, 120, 10, h - 120);
        c.fillStyle = '#2a3140'; poly(c, [[30, 70], [130, 70], [140, 120], [20, 120]]); c.fill();
        c.fillStyle = '#c5cbd3'; c.fillRect(24, 60, 112, 12); c.fillStyle = '#f2f6fc'; c.fillRect(24, 54, 112, 6);
        list.push([34 / w, 78 / h, 92 / w, 30 / h]);
        c.fillStyle = '#8b939e'; c.fillRect(78, 20, 4, 36);
      }, { win: list, red: [[80 / 160, 20 / 420]] });
    }
    {
      const list = [];
      def('terminal', 1024, 160, 340, 30, (c, w, h) => {
        c.fillStyle = '#3a414c'; c.fillRect(20, 50, 984, h - 60);
        c.fillStyle = '#c7ccd4'; poly(c, [[0, 54], [512, 24], [1024, 54], [1024, 62], [0, 62]]); c.fill();
        c.fillStyle = '#f2f6fc'; poly(c, [[0, 52], [512, 22], [1024, 52], [1024, 56], [512, 28], [0, 58]]); c.fill();
        for (let i = 0; i < 46; i++) list.push([(30 + i * 21) / w, 74 / h, 16 / w, 50 / h]);
      }, { scale: 0.78,  win: list, glowWin: 1 });
    }
    // Hamar: the upside-down boat of a hall, lit from below
    {
      const list = [];
      def('vikingskip', 900, 260, 170, 40, (c, w, h) => {
        c.fillStyle = '#4c5866';
        c.beginPath(); c.moveTo(30, h - 40); c.quadraticCurveTo(60, 60, 200, 40); c.lineTo(700, 40); c.quadraticCurveTo(840, 60, 870, h - 40); c.closePath(); c.fill();
        for (let i = 0; i < 24; i++) { const x = 90 + i * 30; c.fillStyle = 'rgba(20,26,34,0.5)'; c.fillRect(x, 46, 4, h - 90); }
        c.fillStyle = '#f0f5fc'; c.beginPath(); c.moveTo(40, h - 60); c.quadraticCurveTo(70, 56, 200, 36); c.lineTo(700, 36); c.quadraticCurveTo(830, 56, 860, h - 60); c.quadraticCurveTo(820, 80, 700, 58); c.lineTo(200, 58); c.quadraticCurveTo(80, 80, 40, h - 60); c.fill();
        c.fillStyle = '#1b222c'; c.fillRect(40, h - 44, 820, 24);
        for (let i = 0; i < 34; i++) list.push([(60 + i * 23.5) / w, (h - 40) / h, 14 / w, 14 / h]);
        c.fillStyle = 'rgba(200,215,235,0.9)'; c.fillRect(0, h - 20, w, 20);
      }, { scale: 0.78,  win: list, flood: [[0.15, 0.85], [0.5, 0.85], [0.85, 0.85]], floodCol: [0.55, 0.75, 1.0] });
    }
    // Lillehammer: the ski jumps on the hillside, inrun lit
    {
      const list = [];
      def('skijump', 640, 640, 320, 320, (c, w, h) => {
        const r = G.RNG(63);
        c.fillStyle = '#121822'; poly(c, [[0, h], [0, 260], [160, 140], [360, 90], [520, 120], [640, 180], [640, h]]); c.fill();
        c.fillStyle = '#1d2533'; for (let i = 0; i < 300; i++) c.fillRect(r() * w, 140 + r() * (h - 140), 3, 6);
        // landing slope (white) and inrun
        c.fillStyle = '#d9e2ef'; poly(c, [[300, 240], [330, 240], [420, h - 40], [330, h - 40]]); c.fill();
        c.fillStyle = '#2a3140'; c.fillRect(268, 120, 10, 130);
        c.strokeStyle = '#9fb0c6'; c.lineWidth = 8; c.beginPath(); c.moveTo(276, 124); c.lineTo(318, 236); c.stroke();
        for (let k = 0; k < 18; k++) list.push([(276 + k * 2.4) / w, (124 + k * 6.4) / h, 4 / w, 4 / h]);
        for (let k = 0; k < 12; k++) list.push([(310 + k * 8) / w, (250 + k * 32) / h, 4 / w, 4 / h]);
        for (let i = 0; i < 120; i++) { const x = r() * w, y = 380 + r() * (h - 400); list.push([x / w, y / h, 3 / w, 3 / h]); }
        fadeSides(c, w, h);
      }, { scale: 0.78,  win: list, glowWin: 1 });
    }
    // a stave church, floodlit
    def('stavkirke', 300, 380, 16, 20, (c, w, h) => {
      const tier = (y, hw, hh, col) => { c.fillStyle = col; poly(c, [[150 - hw, y], [150, y - hh], [150 + hw, y]]); c.fill(); c.fillStyle = 'rgba(240,245,252,0.9)'; poly(c, [[150 - hw * 0.8, y - hh * 0.2], [150, y - hh], [150 + hw * 0.8, y - hh * 0.2], [150, y - hh * 0.8]]); c.fill(); };
      c.fillStyle = '#3d2618'; c.fillRect(40, 250, 220, h - 260);
      c.fillStyle = '#2f1c11'; for (let x = 40; x < 260; x += 8) c.fillRect(x, 250, 3, h - 260);
      tier(258, 130, 60, '#2a1a10'); c.fillStyle = '#3d2618'; c.fillRect(70, 190, 160, 50);
      tier(196, 100, 50, '#2a1a10'); c.fillStyle = '#3d2618'; c.fillRect(95, 140, 110, 40);
      tier(146, 70, 44, '#2a1a10'); c.fillStyle = '#3d2618'; c.fillRect(120, 96, 60, 36);
      tier(104, 40, 80, '#2a1a10');
      c.strokeStyle = '#2a1a10'; c.lineWidth = 4; for (const [x, y, d] of [[24, 200, -1], [276, 200, 1], [52, 144, -1], [248, 144, 1]]) { c.beginPath(); c.moveTo(150 + (x - 150) * 0.85, y); c.quadraticCurveTo(x, y - 12, x + d * 8, y - 22); c.stroke(); }
      c.fillStyle = '#f2f6fc'; c.fillRect(0, h - 12, w, 12);
    }, { flood: [[0.3, 0.97], [0.7, 0.97]], floodCol: [1.0, 0.78, 0.5] });
    {
      const list = [];
      def('slalom', 900, 420, 620, 290, (c, w, h) => {
        const r = G.RNG(64);
        c.fillStyle = '#141b26'; poly(c, [[0, h], [0, 200], [220, 60], [420, 20], [640, 70], [900, 180], [900, h]]); c.fill();
        c.fillStyle = '#1b2331'; for (let i = 0; i < 900; i++) c.fillRect(r() * w, 60 + r() * (h - 60), 2, 5);
        const trail = (x0, y0, x1, y1, wd) => { c.fillStyle = '#c8d3e4'; poly(c, [[x0 - wd, y0], [x0 + wd, y0], [x1 + wd * 2, y1], [x1 - wd * 2, y1]]); c.fill(); for (let k = 0; k < 12; k++) { const t = k / 11; list.push([(x0 + (x1 - x0) * t + wd * 1.6) / w, (y0 + (y1 - y0) * t) / h, 3 / w, 3 / h]); } };
        trail(400, 30, 330, h - 30, 10); trail(440, 40, 560, h - 30, 9); trail(300, 80, 160, h - 30, 8);
        fadeSides(c, w, h);
      }, { scale: 0.78,  win: list, glowWin: 1 });
    }
    {
      const list = [];
      def('kongsvoll', 420, 200, 30, 14, (c, w, h) => {
        const r = G.RNG(65);
        const hus = (x, bw, bh, col) => {
          c.fillStyle = col; c.fillRect(x, h - 14 - bh, bw, bh);
          c.fillStyle = '#e9eef7'; poly(c, [[x - 6, h - 14 - bh + 4], [x + bw / 2, h - 14 - bh - bw * 0.3], [x + bw + 6, h - 14 - bh + 4]]); c.fill();
          for (let k = 0; k < Math.floor(bw / 30); k++) { const wx = x + 10 + k * 30; c.fillStyle = '#1d222b'; c.fillRect(wx, h - 14 - bh + 20, 14, 18); if (r() < 0.8) list.push([wx / w, (h - 14 - bh + 20) / h, 14 / w, 18 / h]); }
        };
        hus(10, 140, 70, '#7a3a22'); hus(170, 110, 60, '#5d4030'); hus(300, 100, 80, '#8a2c22');
        c.fillStyle = '#f2f6fc'; c.fillRect(0, h - 14, w, 14);
      }, { scale: 0.78,  win: list });
    }
    def('timberstack', 512, 160, 28, 8.5, (c, w, h) => {
      const r = G.RNG(66);
      for (let row = 0; row < 5; row++) for (let i = 0; i < 20 - row; i++) {
        const x = 20 + i * 24 + row * 12, y = h - 16 - row * 21;
        c.fillStyle = '#6b4c33'; c.beginPath(); c.arc(x, y, 11, 0, TAU); c.fill();
        c.fillStyle = '#c69a6a'; c.beginPath(); c.arc(x, y, 8.5, 0, TAU); c.fill();
      }
      snowCap(c, [[40, 60], [150, 52], [260, 50], [370, 54], [480, 62]], 10, r);
      c.fillStyle = '#f0f5fd'; c.fillRect(0, h - 8, w, 8);
    }, { scale: 0.78 });
    def('kviknekirke', 300, 340, 18, 20, (c, w, h) => {
      c.fillStyle = '#e8e2d2'; c.fillRect(50, 170, 200, h - 180);
      c.fillStyle = '#2f3138'; poly(c, [[36, 176], [150, 100], [264, 176]]); c.fill();
      snowCap(c, [[34, 176], [90, 140], [150, 100], [210, 140], [266, 176]], 10, G.RNG(3));
      c.fillStyle = '#e8e2d2'; c.fillRect(126, 60, 48, 70);
      c.fillStyle = '#2f3138'; poly(c, [[118, 64], [150, 6], [182, 64]]); c.fill();
      c.fillStyle = '#f2f6fc'; poly(c, [[136, 34], [150, 6], [164, 34], [150, 26]]); c.fill();
      for (const x of [76, 120, 168, 212]) { c.fillStyle = '#1d222b'; c.fillRect(x, 200, 18, 40); }
      c.fillStyle = '#f2f6fc'; c.fillRect(0, h - 12, w, 12);
    }, { flood: [[0.3, 0.97], [0.7, 0.97]], floodCol: [1.0, 0.85, 0.6] });
    def('tyholt', 160, 760, 24, 124, (c, w, h) => {
      c.fillStyle = '#b9c0c9'; poly(c, [[66, h], [72, 160], [88, 160], [94, h]]); c.fill();
      c.fillStyle = '#8e96a1'; poly(c, [[66, h], [72, 160], [78, 160], [76, h]]); c.fill();
      c.fillStyle = '#2a3140'; rr(c, 40, 120, 80, 44, 10); c.fill();
      c.fillStyle = '#c5ccd6'; c.fillRect(36, 112, 88, 10); c.fillRect(36, 162, 88, 8);
      c.fillStyle = '#8b939e'; c.fillRect(77, 10, 6, 104);
    }, { scale: 0.78,  win: [[44 / 160, 128 / 760, 72 / 160, 28 / 760]], red: [[80 / 160, 12 / 760], [80 / 160, 60 / 760]], glowWin: 1 });
    {
      def('nidaros', 900, 600, 110, 74, (c, w, h) => {
        const r = G.RNG(67);
        c.fillStyle = '#7c7a73';
        c.fillRect(120, 250, 660, h - 270);
        c.fillRect(160, 120, 140, 140); c.fillRect(600, 120, 140, 140);
        poly(c, [[160, 122], [230, 40], [300, 122]]); c.fill(); poly(c, [[600, 122], [670, 40], [740, 122]]); c.fill();
        c.fillStyle = '#4a5a50'; poly(c, [[420, 250], [450, 20], [480, 250]]); c.fill();       // copper spire
        c.fillStyle = '#6a6862';
        for (let i = 0; i < 26; i++) { const x = 140 + i * 24; c.fillRect(x, 280 + (i % 3) * 6, 10, 150); }
        for (let k = 0; k < 5; k++) for (let i = 0; i < 9; i++) { c.fillStyle = 'rgba(40,36,30,0.7)'; c.fillRect(330 + i * 26, 300 + k * 46, 14, 34); }
        // the rose window
        c.fillStyle = '#2a1d14'; c.beginPath(); c.arc(450, 210, 54, 0, TAU); c.fill();
        c.fillStyle = '#f2f6fc'; c.fillRect(110, 246, 680, 8); c.fillRect(150, 114, 160, 8); c.fillRect(590, 114, 160, 8);
        c.fillStyle = '#e9eef7'; c.fillRect(0, h - 22, w, 22);
      }, { scale: 0.78,  rose: [450 / 900, 210 / 600, 54 / 900], flood: [[0.2, 0.96], [0.5, 0.96], [0.8, 0.96]], floodCol: [1.0, 0.82, 0.55] });
    }
    // the checkpoint arch posts and a banner (text drawn with glyphs)
    def('maalpost', 64, 512, 0.9, 7.2, (c, w, h) => {
      c.fillStyle = lg(c, 8, 0, 56, 0, [[0, '#7c8693'], [0.5, '#c9d0d9'], [1, '#5f6874']]); c.fillRect(14, 0, 36, h);
      c.fillStyle = 'rgba(240,245,253,0.95)'; c.fillRect(8, h - 14, 48, 14);
    });
  }

  // ---------------- glyphs for road signs (white, bold) ----------------
  function paintGlyphs() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅ0123456789 -–,.\'/!:+';
    const S = 60;
    const m = document.createElement('canvas').getContext('2d');
    m.font = `700 ${S}px ${FONT}`;
    A.glyph = {};
    for (const ch of chars) {
      const gw = Math.ceil(m.measureText(ch).width) + 6;
      const f = def('g_' + ch, gw, S + 18, 0, 0, (c, w, h) => { c.fillStyle = '#fff'; c.font = `700 ${S}px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(ch, 3, S - 2); });
      A.glyph[ch] = { f, adv: (gw - 6) / S, w: gw / S, h: (S + 18) / S };
    }
  }
  // text width in "em"
  A.textW = (s) => { let w = 0; for (const ch of s) { const g = A.glyph[ch] || A.glyph[' ']; w += g.adv; } return w; };
})();
