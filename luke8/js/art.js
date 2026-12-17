'use strict';
/* ART — everything is painted with canvas paths, nothing is loaded. Drawing functions take (ctx, s) where s is the
   size of a tile in pixels and the origin is where the thing stands (feet, base). Pictures that do not move are
   cached per size (G.art.sprite). The look: a moonlit winter night seen from above at a slant, warm lights, cosy
   wooden houses, nisses in red caps and grey wool, and creatures from the old tales drawn round and soft. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;
  const A = (G.art = {});
  const cache = new Map();
  let cacheKey = '';

  A.reset = () => { cache.clear(); };
  // a cached picture: w x h tiles, the origin at (ax, ay) tiles from the top left; draw(ctx, s) paints it
  A.sprite = function (key, s, w, h, ax, ay, draw) {
    const k = G.rs, ck = key + '|' + s.toFixed(2) + '|' + k.toFixed(2);
    let e = cache.get(ck);
    if (!e) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w * s * k)); c.height = Math.max(1, Math.ceil(h * s * k));
      const x = c.getContext('2d');
      x.setTransform(k, 0, 0, k, ax * s * k, ay * s * k);
      draw(x, s);
      e = { c, ox: ax * s, oy: ay * s, w: w * s, h: h * s };
      cache.set(ck, e);
      if (cache.size > 900) cache.delete(cache.keys().next().value);
    }
    return e;
  };
  A.put = function (ctx, e, x, y, flip, alpha) {
    if (alpha != null && alpha < 1) ctx.globalAlpha = alpha;
    if (flip) { ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(e.c, -e.ox, -e.oy, e.w, e.h); ctx.restore(); }
    else ctx.drawImage(e.c, x - e.ox, y - e.oy, e.w, e.h);
    if (alpha != null && alpha < 1) ctx.globalAlpha = 1;
  };

  // ---------- small helpers ----------
  const P = (A.P = {
    ell(c, x, y, rx, ry, fill) { c.beginPath(); c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } },
    circ(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, Math.max(0.01, r), 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } },
    poly(c, pts, fill, stroke, lw) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); } },
    line(c, x0, y0, x1, y1, col, lw) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.stroke(); },
    rect(c, x, y, w, h, fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); },
    shadow(c, s, rx, ry, a) { P.ell(c, 0, 0, rx * s, ry * s, `rgba(20,30,70,${a == null ? 0.28 : a})`); },
    grad(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); for (const [t, col] of stops) g.addColorStop(t, col); return g; },
    // snow lying on top of a shape: a soft white cap
    snowcap(c, x, y, w, h) { c.beginPath(); c.ellipse(x, y, w, h, 0, Math.PI, TAU); c.ellipse(x, y, w, h * 0.45, 0, 0, Math.PI); c.fillStyle = '#f4f8ff'; c.fill(); },
  });

  // a soft round light (white, alpha falling off), used for light pools and glows: drawn scaled
  A.blob = (function () {
    let c = null;
    return function () {
      if (c) return c;
      c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(255,255,255,0.92)'); g.addColorStop(0.8, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      return c;
    };
  })();
  A.glow = (function () {
    const m = new Map();
    return function (col) {
      let c = m.get(col);
      if (c) return c;
      c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, col); g.addColorStop(0.35, col.replace(/[\d.]+\)$/, (a) => (parseFloat(a) * 0.45).toFixed(3) + ')')); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      m.set(col, c);
      return c;
    };
  })();

  // ---------- the nisse (towers and the hero use the same little man) ----------
  // pose: { arm: -1..1 (throwing arm angle), hat: colour, coat, scale, lantern: bool, beard: bool }
  A.nisse = function (c, s, o) {
    o = o || {};
    const k = (o.scale || 1) * s;
    const coat = o.coat || '#7d8696', hat = o.hat || '#d1262f', skin = '#f1c7a5';
    c.save();
    c.scale(k, k);
    // legs and boots
    const st = o.step || 0;
    P.ell(c, -0.07 + st * 0.03, -0.03, 0.06, 0.035, '#3a2a22'); P.ell(c, 0.08 - st * 0.03, -0.03, 0.06, 0.035, '#3a2a22');
    // body: a round grey wool coat with a belt
    P.ell(c, 0, -0.2, 0.17, 0.19, coat);
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.ellipse(-0.05, -0.26, 0.07, 0.1, -0.3, 0, TAU); c.fill();
    P.rect(c, -0.16, -0.17, 0.32, 0.035, '#4a2e1c');
    // the throwing arm
    const a = o.arm == null ? 0.3 : o.arm;
    c.save(); c.translate(0.12, -0.27); c.rotate(-a * 1.6 - 0.2);
    P.ell(c, 0.08, 0, 0.09, 0.045, coat); P.circ(c, 0.17, 0, 0.04, '#e8e0d8');
    if (o.ball) P.circ(c, 0.2, -0.02, 0.05, '#ffffff');
    c.restore();
    // head, beard, nose
    P.circ(c, 0, -0.44, 0.1, skin);
    if (o.beard !== false) { c.beginPath(); c.moveTo(-0.1, -0.44); c.quadraticCurveTo(0, -0.24, 0.1, -0.44); c.closePath(); c.fillStyle = '#f2f2f2'; c.fill(); }
    P.circ(c, 0.03, -0.45, 0.03, '#e89a86');
    P.circ(c, -0.035, -0.48, 0.012, '#222'); P.circ(c, 0.05, -0.48, 0.012, '#222');
    // the red cap, leaning back, with a white tassel
    c.beginPath(); c.moveTo(-0.12, -0.49); c.quadraticCurveTo(-0.08, -0.72, -0.25, -0.78); c.quadraticCurveTo(0.02, -0.7, 0.12, -0.49); c.closePath();
    c.fillStyle = hat; c.fill();
    P.ell(c, 0, -0.5, 0.125, 0.035, '#f4f4f4');
    P.circ(c, -0.26, -0.78, 0.04, '#f4f4f4');
    c.restore();
  };

  // ---------- defenders ----------
  // Each is drawn standing on its tile: base at (0, 0.32) tiles below the centre. Level 0..2.
  const WOOD = '#6b4528', WOOD2 = '#8a5a34', IRON = '#2c2f38', STONE = '#8f98a8';
  function snowWall(c, s, w) {
    P.ell(c, 0, 0, w * s, 0.16 * s, '#cfdcf0');
    c.beginPath(); c.ellipse(0, -0.02 * s, w * s, 0.2 * s, 0, Math.PI, TAU); c.fillStyle = '#eef4fc'; c.fill();
    for (let i = -2; i <= 2; i++) { c.strokeStyle = 'rgba(150,170,210,0.5)'; c.lineWidth = s * 0.012; c.beginPath(); c.moveTo(i * w * 0.38 * s, -0.2 * s); c.lineTo(i * w * 0.4 * s, 0.02 * s); c.stroke(); }
  }
  A.tower = function (c, s, type, lv, t, st) {
    // st: live state for animation { act (0..1), aim (-1/1), snuff, chill }
    st = st || {};
    switch (type) {
      case 'lantern': {
        P.shadow(c, s, 0.22, 0.08);
        const h = [0.95, 1.18, 1.3][lv];
        P.rect(c, -0.04 * s, -h * s, 0.08 * s, h * s, WOOD);
        P.rect(c, -0.12 * s, -0.04 * s, 0.24 * s, 0.06 * s, WOOD2);
        P.line(c, 0, -h * s, 0.16 * s, -h * s, WOOD, s * 0.04);
        const lx = 0.16 * s, ly = -h * s + 0.05 * s, lw = (lv === 2 ? 0.17 : 0.13) * s;
        P.line(c, lx, -h * s, lx, ly, IRON, s * 0.015);
        const on = !(st.snuff > 0);
        const fl = on ? 0.85 + 0.15 * Math.sin(t * 13 + (st.seed || 0)) : 0;
        c.fillStyle = on ? `rgba(255,${200 + 30 * fl | 0},110,1)` : '#3a3f4e';
        c.fillRect(lx - lw / 2, ly, lw, lw * 1.35);
        c.strokeStyle = lv === 2 ? '#c9a24a' : IRON; c.lineWidth = s * 0.02; c.strokeRect(lx - lw / 2, ly, lw, lw * 1.35);
        P.poly(c, [[lx - lw * 0.65, ly], [lx + lw * 0.65, ly], [lx, ly - lw * 0.55]], lv === 2 ? '#c9a24a' : IRON);
        if (on) P.circ(c, lx, ly + lw * 0.75, lw * 0.22 * fl, '#fff6d0');
        if (lv === 2) { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + t * 0.6; P.line(c, lx + Math.cos(a) * lw * 0.75, ly - lw * 0.9 + Math.sin(a) * lw * 0.75, lx + Math.cos(a) * lw, ly - lw * 0.9 + Math.sin(a) * lw, '#ffd75a', s * 0.015); } P.circ(c, lx, ly - lw * 0.9, lw * 0.4, '#ffd75a'); }
        if (lv >= 1) P.snowcap(c, lx, ly - lw * 0.5, lw * 0.6, lw * 0.25);
        break;
      }
      case 'snow': {
        P.shadow(c, s, 0.4, 0.13);
        const n = lv === 2 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          c.save(); c.translate((n === 2 ? (i ? 0.17 : -0.17) : 0) * s, -0.12 * s);
          const throwing = st.act > 0 && (n === 1 || i === (st.twin | 0));
          const arm = throwing ? -0.6 + (0.25 - st.act) * 6 : 0.35;
          if ((st.aim || 1) < 0) c.scale(-1, 1);
          A.nisse(c, s, { scale: lv ? 0.9 : 0.85, arm, ball: !throwing, hat: lv === 2 && i ? '#2b6fd1' : '#d1262f' });
          c.restore();
        }
        snowWall(c, s, lv ? 0.42 : 0.36);
        // a pile of snowballs
        for (const [x, y] of [[-0.25, -0.02], [-0.18, 0.0], [-0.215, -0.06]]) P.circ(c, x * s, y * s, 0.045 * s, '#ffffff');
        if (lv >= 1) { P.line(c, 0.32 * s, -0.05 * s, 0.32 * s, -0.62 * s, WOOD, s * 0.025); P.poly(c, [[0.32 * s, -0.62 * s], [0.52 * s, -0.55 * s], [0.32 * s, -0.48 * s]], '#c8102e'); }
        break;
      }
      case 'pot': {
        P.shadow(c, s, 0.36, 0.12);
        const r = [0.24, 0.28, 0.32][lv] * s;
        // tripod and fire
        P.line(c, -r * 1.2, 0, 0, -r * 2.6, IRON, s * 0.025); P.line(c, r * 1.2, 0, 0, -r * 2.6, IRON, s * 0.025);
        const f = 0.8 + 0.2 * Math.sin(t * 11);
        P.ell(c, 0, -0.02 * s, r * 0.7, r * 0.25, '#4a2a18');
        P.ell(c, 0, -0.06 * s, r * 0.5 * f, r * 0.35 * f, '#ff9a3a'); P.ell(c, 0, -0.07 * s, r * 0.25 * f, r * 0.22 * f, '#ffe28a');
        // the pot
        P.line(c, 0, -r * 2.6, 0, -r * 1.5, IRON, s * 0.012);
        c.beginPath(); c.ellipse(0, -r * 0.95, r, r * 0.75, 0, 0, Math.PI); c.lineTo(-r, -r * 0.95); c.fillStyle = '#1f2128'; c.fill();
        P.ell(c, 0, -r * 0.95, r, r * 0.32, '#30333d');
        P.ell(c, 0, -r * 0.95, r * 0.86, r * 0.25, lv === 2 ? '#fff1c8' : '#f6e8c0');
        if (lv === 2) { P.circ(c, r * 0.2, -r * 0.98, r * 0.08, '#c8915a'); P.circ(c, -r * 0.3, -r * 0.94, r * 0.07, '#7a3a1e'); }
        P.circ(c, r * 0.05, -r * 0.98, r * 0.1, '#f2c14a');
        // a wooden spoon
        P.line(c, r * 0.4, -r * 1.0, r * 1.1, -r * 1.9, WOOD2, s * 0.03);
        break;
      }
      case 'smithy': {
        P.shadow(c, s, 0.45, 0.15);
        // a little open shed: posts, a snowy roof, the forge glowing at the back
        const w = [0.4, 0.44, 0.46][lv] * s;
        P.rect(c, -w, -0.62 * s, w * 2, 0.62 * s, lv === 2 ? '#5d5e66' : '#4a3020');
        const glow = 0.7 + 0.3 * Math.sin(t * 7) + (st.act > 0 ? 0.4 : 0);
        P.ell(c, -w * 0.45, -0.2 * s, w * 0.35, 0.14 * s, `rgba(255,${120 + 60 * Math.min(1, glow) | 0},40,1)`);
        P.rect(c, -w * 0.8, -0.32 * s, w * 0.7, 0.1 * s, lv === 2 ? '#3f4048' : '#2f2018');
        if (lv === 2) { P.rect(c, -w * 0.9, -1.15 * s, 0.16 * s, 0.6 * s, '#6c6e78'); P.circ(c, -w * 0.82, -1.18 * s, 0.07 * s, '#9aa0ad'); }
        P.poly(c, [[-w * 1.2, -0.58 * s], [w * 1.2, -0.58 * s], [w * 0.9, -0.86 * s], [-w * 0.9, -0.86 * s]], '#3a2416');
        P.poly(c, [[-w * 1.25, -0.62 * s], [w * 1.25, -0.62 * s], [w * 0.92, -0.9 * s], [-w * 0.92, -0.9 * s]], '#eef4fc');
        // anvil and the smith
        P.poly(c, [[w * 0.05, -0.1 * s], [w * 0.55, -0.1 * s], [w * 0.65, -0.2 * s], [-w * 0.05, -0.2 * s]], IRON);
        P.rect(c, w * 0.2, -0.1 * s, w * 0.2, 0.1 * s, IRON);
        c.save(); c.translate(w * 0.75, 0);
        const ham = st.act > 0 ? -1 + st.act * 6 : 0.6;
        A.nisse(c, s, { scale: 0.75, arm: ham, coat: '#5a4636', hat: '#b81f2a' });
        c.restore();
        // horseshoes on the wall
        for (let i = 0; i <= lv; i++) { c.beginPath(); c.arc((-w * 0.2 + i * 0.13 * s), -0.48 * s, 0.045 * s, 0.2, Math.PI - 0.2, true); c.strokeStyle = '#c0c6d2'; c.lineWidth = s * 0.02; c.stroke(); }
        break;
      }
      case 'bell': {
        P.shadow(c, s, 0.38, 0.13);
        const h = [1.15, 1.35, 1.55][lv] * s, w = 0.3 * s;
        // a stave-built frame with a small roof
        for (const x of [-w, w]) P.rect(c, x - 0.035 * s, -h, 0.07 * s, h, WOOD);
        P.line(c, -w, -0.2 * s, w, -h * 0.55, WOOD2, s * 0.03); P.line(c, w, -0.2 * s, -w, -h * 0.55, WOOD2, s * 0.03);
        P.poly(c, [[-w * 1.5, -h], [w * 1.5, -h], [0, -h - 0.45 * s]], '#3a2416');
        P.poly(c, [[-w * 1.55, -h + 0.02 * s], [-w * 0.2, -h - 0.36 * s], [-w * 0.5, -h - 0.1 * s]], '#eef4fc');
        P.poly(c, [[w * 1.55, -h + 0.02 * s], [w * 0.2, -h - 0.36 * s], [w * 0.5, -h - 0.1 * s]], '#eef4fc');
        if (lv === 2) { // dragon heads on the roof ridge
          for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * w * 0.2, -h - 0.4 * s); c.quadraticCurveTo(sx * w * 0.9, -h - 0.75 * s, sx * w * 1.2, -h - 0.55 * s); c.strokeStyle = '#3a2416'; c.lineWidth = s * 0.05; c.stroke(); }
        }
        // the bell swings when it rings
        const sw = st.act > 0 ? Math.sin(t * 20) * st.act * 0.5 : 0;
        c.save(); c.translate(0, -h + 0.06 * s); c.rotate(sw);
        const bc = lv === 2 ? '#f2c14a' : '#c8913a';
        c.beginPath(); c.moveTo(-0.07 * s, 0); c.quadraticCurveTo(-0.09 * s, 0.18 * s, -0.17 * s, 0.3 * s); c.lineTo(0.17 * s, 0.3 * s); c.quadraticCurveTo(0.09 * s, 0.18 * s, 0.07 * s, 0); c.closePath();
        c.fillStyle = bc; c.fill();
        P.circ(c, 0, 0.32 * s, 0.035 * s, '#7a5520');
        c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(-0.06 * s, 0.05 * s, 0.025 * s, 0.2 * s);
        c.restore();
        P.rect(c, -w * 1.2, -0.06 * s, w * 2.4, 0.08 * s, WOOD2);
        break;
      }
      case 'fire': {
        P.shadow(c, s, 0.34, 0.12);
        if (lv < 2) {
          const r = [0.22, 0.27][lv] * s;
          for (const x of [-r * 0.8, 0, r * 0.8]) P.line(c, x, 0, x * 0.6, -r * 1.6, IRON, s * 0.025);
          c.beginPath(); c.moveTo(-r, -r * 1.6); c.lineTo(r, -r * 1.6); c.lineTo(r * 0.6, -r * 0.9); c.lineTo(-r * 0.6, -r * 0.9); c.closePath(); c.fillStyle = IRON; c.fill();
          for (let i = -2; i <= 2; i++) P.line(c, i * r * 0.35, -r * 1.6, i * r * 0.25, -r * 0.95, '#4b4f5c', s * 0.012);
          A.flames(c, 0, -r * 1.6, r * 1.1, r * (1.9 + 0.3 * lv), t, st.snuff > 0);
        } else {
          // the big midsummer pile of logs
          for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.28; P.line(c, Math.cos(a) * 0.08 * s, -0.55 * s, Math.cos(a) * 0.42 * s, 0, i % 2 ? WOOD : WOOD2, s * 0.06); }
          A.flames(c, 0, -0.2 * s, 0.4 * s, 0.85 * s, t, st.snuff > 0);
        }
        break;
      }
      case 'rocket': {
        P.shadow(c, s, 0.4, 0.13);
        // a slanted wooden ramp with rockets in it
        const n = [2, 3, 5][lv];
        P.poly(c, [[-0.36 * s, 0], [0.32 * s, 0], [0.28 * s, -0.12 * s], [-0.38 * s, -0.12 * s]], WOOD2);
        c.save(); c.translate(-0.05 * s, -0.12 * s); c.rotate(-0.9 + (st.act > 0 ? st.act * 0.3 : 0));
        P.rect(c, -0.06 * s, -0.08 * s, 0.75 * s, 0.16 * s, WOOD);
        const cols = ['#ff4f6a', '#ffd34a', '#4fd1ff', '#9b7bff', '#5aff9a'];
        for (let i = 0; i < n; i++) {
          const y = (-0.07 + (i % 3) * 0.045 + (i > 2 ? 0.02 : 0)) * s, x = (0.12 + (i > 2 ? 0.12 : 0)) * s;
          if (st.act > 0.15 && i === 0) continue;
          P.rect(c, x, y, 0.34 * s, 0.035 * s, cols[i % cols.length]);
          P.poly(c, [[x + 0.34 * s, y - 0.005 * s], [x + 0.42 * s, y + 0.0175 * s], [x + 0.34 * s, y + 0.04 * s]], '#f4f4f4');
          P.line(c, x, y + 0.0175 * s, x - 0.22 * s, y + 0.0175 * s, '#c8a060', s * 0.01);
        }
        c.restore();
        P.snowcap(c, -0.3 * s, -0.12 * s, 0.1 * s, 0.04 * s);
        break;
      }
      default: break;
    }
  };
  // flames: a few layered tongues that flicker with time
  A.flames = function (c, x, y, w, h, t, out) {
    if (out) { for (let i = 0; i < 3; i++) P.circ(c, x + (i - 1) * w * 0.3, y - h * 0.1, w * 0.15, '#4a3a38'); return; }
    const L = [['rgba(255,90,30,0.95)', 1], ['rgba(255,170,40,0.95)', 0.72], ['rgba(255,240,170,1)', 0.42]];
    for (const [col, k] of L) {
      c.beginPath();
      c.moveTo(x - w * k, y);
      const n = 4;
      for (let i = 0; i <= n; i++) {
        const fx = x - w * k + (2 * w * k * i) / n;
        const fh = h * k * (0.55 + 0.45 * Math.sin(t * (9 + i * 2.3) + i * 1.7)) * (i === 2 ? 1.2 : i % 2 ? 0.75 : 0.9);
        c.quadraticCurveTo(fx - (w * k) / n, y - fh * 0.5, fx, y - fh);
      }
      c.lineTo(x + w * k, y);
      c.closePath(); c.fillStyle = col; c.fill();
    }
  };

  // ---------- creatures ----------
  // f: frame 0..1 (walk cycle), o: { hp share, stunned, eat, lit }
  A.EYES = { tusse: '#9dff7a', bukk: '#ff5a4a', troll: '#ffd84a', hulder: null, nokk: '#6affe8', draug: '#c8ff9a', rider: '#bfe8ff', giant: '#ffb84a', lussi: '#e8f4ff' };
  A.foe = function (c, s, k, f, t, o) {
    o = o || {};
    const bob = Math.sin(f * TAU) * 0.03 * s, step = Math.sin(f * TAU);
    switch (k) {
      case 'tusse': {
        P.shadow(c, s, 0.17, 0.06);
        P.ell(c, -0.06 * s + step * 0.03 * s, -0.02 * s, 0.05 * s, 0.03 * s, '#3b3a34'); P.ell(c, 0.06 * s - step * 0.03 * s, -0.02 * s, 0.05 * s, 0.03 * s, '#3b3a34');
        c.save(); c.translate(0, bob);
        // a round little body in a grey-green hood with a long nose
        P.ell(c, 0, -0.17 * s, 0.13 * s, 0.15 * s, '#6f7a5e');
        c.beginPath(); c.moveTo(-0.12 * s, -0.22 * s); c.quadraticCurveTo(-0.02 * s, -0.5 * s, 0.05 * s, -0.48 * s); c.quadraticCurveTo(0.12 * s, -0.36 * s, 0.12 * s, -0.22 * s); c.closePath(); c.fillStyle = '#5a6648'; c.fill();
        P.ell(c, 0.04 * s, -0.28 * s, 0.08 * s, 0.07 * s, '#c9b79a');
        c.beginPath(); c.moveTo(0.08 * s, -0.29 * s); c.quadraticCurveTo(0.2 * s, -0.27 * s, 0.22 * s, -0.22 * s); c.quadraticCurveTo(0.15 * s, -0.24 * s, 0.08 * s, -0.25 * s); c.fillStyle = '#b89a7a'; c.fill();
        P.circ(c, 0.02 * s, -0.3 * s, 0.018 * s, '#1a1a14'); P.circ(c, 0.08 * s, -0.31 * s, 0.018 * s, '#1a1a14');
        // a little sack for the cookies
        P.ell(c, -0.12 * s, -0.14 * s, 0.07 * s, 0.08 * s, '#9a8460');
        c.restore();
        break;
      }
      case 'bukk': {
        P.shadow(c, s, 0.2, 0.07);
        const hop = Math.abs(Math.sin(f * TAU)) * 0.08 * s;
        c.save(); c.translate(0, -hop);
        P.line(c, -0.05 * s, -0.12 * s, -0.08 * s + step * 0.05 * s, 0, '#3a2a1e', s * 0.04); P.line(c, 0.05 * s, -0.12 * s, 0.08 * s - step * 0.05 * s, 0, '#3a2a1e', s * 0.04);
        // a straw coat
        c.beginPath(); c.moveTo(-0.16 * s, -0.1 * s); c.lineTo(-0.11 * s, -0.42 * s); c.lineTo(0.11 * s, -0.42 * s); c.lineTo(0.16 * s, -0.1 * s); c.closePath(); c.fillStyle = '#c9a75a'; c.fill();
        for (let i = -3; i <= 3; i++) P.line(c, i * 0.045 * s, -0.4 * s, i * 0.055 * s, -0.1 * s, 'rgba(120,90,40,0.6)', s * 0.008);
        // the goat mask: white face, horns, a beard
        P.ell(c, 0.02 * s, -0.5 * s, 0.1 * s, 0.12 * s, '#f2efe6');
        c.beginPath(); c.moveTo(-0.05 * s, -0.58 * s); c.quadraticCurveTo(-0.22 * s, -0.72 * s, -0.18 * s, -0.86 * s); c.quadraticCurveTo(-0.12 * s, -0.7 * s, -0.01 * s, -0.6 * s); c.fillStyle = '#5a4a3a'; c.fill();
        c.beginPath(); c.moveTo(0.07 * s, -0.58 * s); c.quadraticCurveTo(0.2 * s, -0.74 * s, 0.24 * s, -0.86 * s); c.quadraticCurveTo(0.22 * s, -0.7 * s, 0.1 * s, -0.6 * s); c.fillStyle = '#5a4a3a'; c.fill();
        P.poly(c, [[0.0 * s, -0.4 * s], [0.06 * s, -0.4 * s], [0.03 * s, -0.3 * s]], '#e0dccf');
        P.circ(c, -0.01 * s, -0.53 * s, 0.017 * s, '#c8102e'); P.circ(c, 0.06 * s, -0.53 * s, 0.017 * s, '#c8102e');
        P.ell(c, 0.07 * s, -0.46 * s, 0.03 * s, 0.02 * s, '#2a2a2a');
        // a bell around the neck
        P.circ(c, 0.03 * s, -0.37 * s, 0.025 * s, '#e8c04a');
        c.restore();
        break;
      }
      case 'troll': case 'giant': {
        const g = k === 'giant', sc = g ? 1.6 : 1;
        P.shadow(c, s, 0.36 * sc, 0.12 * sc);
        c.save(); c.scale(sc, sc); c.translate(0, bob * 0.5);
        // big feet, a heavy body with moss, a tail with a tuft
        P.ell(c, -0.12 * s + step * 0.04 * s, -0.03 * s, 0.1 * s, 0.05 * s, '#5c6150'); P.ell(c, 0.12 * s - step * 0.04 * s, -0.03 * s, 0.1 * s, 0.05 * s, '#5c6150');
        c.beginPath(); c.moveTo(-0.2 * s, -0.25 * s); c.quadraticCurveTo(-0.42 * s, -0.2 * s, -0.4 * s, -0.42 * s); c.strokeStyle = '#6d735e'; c.lineWidth = s * 0.04; c.stroke();
        P.circ(c, -0.4 * s, -0.44 * s, 0.05 * s, '#3c3f30');
        P.ell(c, 0, -0.33 * s, 0.26 * s, 0.3 * s, '#7c846c');
        c.fillStyle = 'rgba(255,255,255,0.08)'; c.beginPath(); c.ellipse(-0.08 * s, -0.42 * s, 0.1 * s, 0.14 * s, -0.4, 0, TAU); c.fill();
        P.ell(c, 0.02 * s, -0.25 * s, 0.17 * s, 0.13 * s, '#8f8a70');
        // arms
        P.ell(c, -0.24 * s, -0.25 * s - step * 0.03 * s, 0.07 * s, 0.14 * s, '#737b63'); P.ell(c, 0.25 * s, -0.25 * s + step * 0.03 * s, 0.07 * s, 0.14 * s, '#737b63');
        const heads = g ? Math.max(1, o.heads || 3) : 1;
        const hx = heads === 1 ? [0.02] : heads === 2 ? [-0.1, 0.13] : [-0.16, 0.02, 0.2];
        for (let i = 0; i < heads; i++) {
          c.save(); c.translate(hx[i] * s, (i === 1 && heads === 3 ? -0.08 : 0) * s);
          P.circ(c, 0, -0.62 * s, 0.13 * s, '#7c846c');
          // a long nose, small eyes, moss and a little spruce on top
          c.beginPath(); c.moveTo(0.04 * s, -0.62 * s); c.quadraticCurveTo(0.24 * s, -0.6 * s, 0.22 * s, -0.5 * s); c.quadraticCurveTo(0.12 * s, -0.52 * s, 0.03 * s, -0.55 * s); c.fillStyle = '#8f9478'; c.fill();
          P.circ(c, -0.01 * s, -0.66 * s, 0.022 * s, '#ffe26a'); P.circ(c, 0.08 * s, -0.66 * s, 0.022 * s, '#ffe26a');
          P.circ(c, -0.01 * s, -0.66 * s, 0.01 * s, '#222'); P.circ(c, 0.08 * s, -0.66 * s, 0.01 * s, '#222');
          P.ell(c, -0.04 * s, -0.74 * s, 0.09 * s, 0.04 * s, '#4f6b3a');
          P.poly(c, [[-0.06 * s, -0.95 * s], [-0.12 * s, -0.76 * s], [0.0 * s, -0.76 * s]], '#2f4f34');
          P.snowcap(c, -0.06 * s, -0.84 * s, 0.04 * s, 0.02 * s);
          c.restore();
        }
        c.restore();
        break;
      }
      case 'hulder': {
        P.shadow(c, s, 0.17, 0.06);
        c.save(); c.translate(0, bob * 0.6);
        // a blue dress, long golden hair, a cow's tail peeking out
        c.beginPath(); c.moveTo(-0.16 * s, 0); c.quadraticCurveTo(-0.1 * s, -0.3 * s, -0.07 * s, -0.42 * s); c.lineTo(0.07 * s, -0.42 * s); c.quadraticCurveTo(0.1 * s, -0.3 * s, 0.16 * s, 0); c.closePath();
        c.fillStyle = '#3a5a9c'; c.fill();
        P.line(c, -0.13 * s, -0.05 * s, 0.13 * s, -0.05 * s, '#c8d4f0', s * 0.015);
        c.beginPath(); c.moveTo(-0.14 * s, -0.08 * s); c.quadraticCurveTo(-0.3 * s, -0.05 * s + step * 0.04 * s, -0.27 * s, 0.03 * s); c.strokeStyle = '#a87a5a'; c.lineWidth = s * 0.025; c.stroke();
        P.circ(c, -0.27 * s, 0.04 * s, 0.03 * s, '#6a4a3a');
        P.circ(c, 0, -0.52 * s, 0.085 * s, '#f3d6c2');
        c.beginPath(); c.moveTo(-0.09 * s, -0.55 * s); c.quadraticCurveTo(-0.14 * s, -0.25 * s, -0.11 * s, -0.12 * s); c.lineTo(-0.04 * s, -0.4 * s); c.quadraticCurveTo(0, -0.62 * s, 0.09 * s, -0.55 * s); c.quadraticCurveTo(0.12 * s, -0.4 * s, 0.1 * s, -0.3 * s); c.lineTo(0.06 * s, -0.5 * s); c.closePath();
        c.fillStyle = '#e8c45a'; c.fill();
        P.circ(c, 0.03 * s, -0.53 * s, 0.012 * s, '#2a3a5a');
        // a wreath of lingonberries
        for (let i = 0; i < 5; i++) P.circ(c, (-0.07 + i * 0.035) * s, -0.61 * s, 0.014 * s, i % 2 ? '#3a6a3a' : '#d02a3a');
        c.restore();
        break;
      }
      case 'nokk': {
        // a pale water-horse swimming under the ice: ripples, a head and a mane above the surface
        const w = Math.sin(t * 3 + f * TAU) * 0.02 * s;
        c.strokeStyle = 'rgba(200,240,255,0.55)'; c.lineWidth = s * 0.018;
        for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(-0.1 * s * i, 0, (0.2 + i * 0.1) * s, (0.07 + i * 0.03) * s, 0, Math.PI * 0.1, Math.PI * 0.9); c.stroke(); }
        P.ell(c, 0, 0.0, 0.24 * s, 0.08 * s, 'rgba(10,40,60,0.6)');
        c.save(); c.translate(0.05 * s, w);
        c.beginPath(); c.moveTo(-0.12 * s, 0); c.quadraticCurveTo(-0.1 * s, -0.3 * s, 0.02 * s, -0.36 * s); c.quadraticCurveTo(0.2 * s, -0.36 * s, 0.24 * s, -0.24 * s); c.quadraticCurveTo(0.2 * s, -0.2 * s, 0.08 * s, -0.22 * s); c.quadraticCurveTo(0.04 * s, -0.1 * s, 0.08 * s, 0); c.closePath();
        c.fillStyle = '#d8ecf4'; c.fill();
        c.beginPath(); c.moveTo(-0.1 * s, -0.05 * s); c.quadraticCurveTo(-0.2 * s, -0.25 * s, -0.02 * s, -0.4 * s); c.quadraticCurveTo(-0.08 * s, -0.22 * s, 0.0, -0.05 * s); c.fillStyle = '#7ab8c8'; c.fill();
        P.circ(c, 0.1 * s, -0.29 * s, 0.018 * s, '#1a4a5a');
        c.restore();
        break;
      }
      case 'draug': {
        P.shadow(c, s, 0.2, 0.07);
        c.save(); c.translate(0, bob * 0.4);
        P.line(c, -0.06 * s, -0.12 * s, -0.08 * s + step * 0.03 * s, 0, '#2a3a30', s * 0.05); P.line(c, 0.06 * s, -0.12 * s, 0.08 * s - step * 0.03 * s, 0, '#2a3a30', s * 0.05);
        // a fisherman's oilskin, wet and torn, seaweed, a sou'wester
        c.beginPath(); c.moveTo(-0.18 * s, -0.08 * s); c.lineTo(-0.12 * s, -0.46 * s); c.lineTo(0.12 * s, -0.46 * s); c.lineTo(0.18 * s, -0.08 * s); c.lineTo(0.1 * s, -0.12 * s); c.lineTo(0.03 * s, -0.06 * s); c.lineTo(-0.06 * s, -0.12 * s); c.closePath();
        c.fillStyle = '#c9b23a'; c.fill();
        for (let i = 0; i < 4; i++) P.line(c, (-0.1 + i * 0.07) * s, -0.4 * s, (-0.12 + i * 0.075) * s, -0.15 * s, 'rgba(60,110,60,0.8)', s * 0.02);
        P.circ(c, 0, -0.55 * s, 0.09 * s, '#b8d4c0');
        P.circ(c, -0.03 * s, -0.56 * s, 0.018 * s, '#e8ffd0'); P.circ(c, 0.04 * s, -0.56 * s, 0.018 * s, '#e8ffd0');
        P.ell(c, 0, -0.63 * s, 0.15 * s, 0.04 * s, '#b09a2a'); P.ell(c, 0, -0.67 * s, 0.09 * s, 0.07 * s, '#c9b23a');
        // drips
        for (let i = 0; i < 3; i++) { const dy = ((t * 1.3 + i * 0.33) % 1) * 0.12 * s; P.circ(c, (-0.12 + i * 0.11) * s, -0.08 * s + dy, 0.012 * s, 'rgba(160,220,255,0.8)'); }
        c.restore();
        break;
      }
      case 'rider': case 'lussi': {
        // a ghost rider on a black horse, flying: a shadow on the ground far below
        const L = k === 'lussi', sc = L ? 1.5 : 1;
        P.ell(c, 0, 0, 0.22 * s * sc, 0.06 * s * sc, 'rgba(20,30,70,0.22)');
        c.save(); c.translate(0, -0.55 * s - bob * 2); c.scale(sc, sc);
        // a pale trail
        const tg = c.createLinearGradient(-0.6 * s, 0, 0, 0); tg.addColorStop(0, 'rgba(180,220,255,0)'); tg.addColorStop(1, L ? 'rgba(230,240,255,0.5)' : 'rgba(160,210,255,0.35)');
        c.fillStyle = tg; c.beginPath(); c.moveTo(-0.65 * s, -0.05 * s); c.quadraticCurveTo(-0.3 * s, -0.2 * s, 0, -0.18 * s); c.lineTo(0, 0.06 * s); c.quadraticCurveTo(-0.3 * s, 0.08 * s, -0.65 * s, -0.05 * s); c.fill();
        // the horse
        const leg = Math.sin(f * TAU) * 0.08 * s;
        P.line(c, -0.12 * s, 0.02 * s, -0.2 * s - leg, 0.16 * s, '#151820', s * 0.035); P.line(c, 0.12 * s, 0.02 * s, 0.2 * s + leg, 0.15 * s, '#151820', s * 0.035);
        P.ell(c, 0, -0.02 * s, 0.2 * s, 0.09 * s, '#1c2029');
        c.beginPath(); c.moveTo(0.14 * s, -0.06 * s); c.quadraticCurveTo(0.22 * s, -0.2 * s, 0.3 * s, -0.18 * s); c.lineTo(0.32 * s, -0.12 * s); c.quadraticCurveTo(0.24 * s, -0.1 * s, 0.2 * s, 0.0); c.closePath(); c.fillStyle = '#1c2029'; c.fill();
        P.circ(c, 0.28 * s, -0.17 * s, 0.012 * s, L ? '#e8f4ff' : '#9fd8ff');
        c.beginPath(); c.moveTo(-0.2 * s, -0.04 * s); c.quadraticCurveTo(-0.34 * s, 0.0, -0.4 * s, 0.08 * s + leg * 0.4); c.strokeStyle = '#2a3040'; c.lineWidth = s * 0.03; c.stroke();
        // the rider: a hooded cloak streaming back
        c.beginPath(); c.moveTo(-0.08 * s, -0.08 * s); c.quadraticCurveTo(-0.34 * s, -0.22 * s + leg * 0.4, -0.42 * s, -0.16 * s); c.quadraticCurveTo(-0.2 * s, -0.36 * s, 0.02 * s, -0.4 * s); c.lineTo(0.06 * s, -0.08 * s); c.closePath();
        c.fillStyle = L ? '#e8ecf6' : '#3a4a6a'; c.fill();
        P.circ(c, 0.02 * s, -0.38 * s, 0.06 * s, L ? '#f8fbff' : '#2a3450');
        P.circ(c, 0.045 * s, -0.385 * s, 0.012 * s, L ? '#7aa0ff' : '#cfeaff');
        if (L) { for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.35; P.line(c, 0.02 * s + Math.cos(a) * 0.07 * s, -0.4 * s + Math.sin(a) * 0.07 * s, 0.02 * s + Math.cos(a) * 0.14 * s, -0.4 * s + Math.sin(a) * 0.14 * s, '#fff2b0', s * 0.02); } }
        c.restore();
        break;
      }
      default: break;
    }
  };
  // a troll turned to stone at sunrise
  A.statue = function (c, s, k) {
    c.save();
    c.filter = 'none';
    A.foe(c, s, k, 0, 0, { heads: 3 });
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(140,146,160,0.86)'; c.fillRect(-1.5 * s, -2 * s, 3 * s, 2.2 * s);
    c.restore();
  };

  // ---------- the hero ----------
  A.hero = function (c, s, h, t, col) {
    const step = Math.sin(h.walk * 7) * (Math.abs(h.tx - h.x) + Math.abs(h.ty - h.y) > 0.03 ? 1 : 0);
    P.shadow(c, s, 0.18, 0.06);
    c.save();
    if (h.face < 0) c.scale(-1, 1);
    // the lantern on a pole behind him
    P.line(c, -0.1 * s, -0.05 * s, -0.22 * s, -0.95 * s, '#6b4528', s * 0.03);
    P.line(c, -0.22 * s, -0.95 * s, -0.34 * s, -0.92 * s, '#6b4528', s * 0.025);
    P.line(c, -0.34 * s, -0.92 * s, -0.34 * s, -0.84 * s, '#2c2f38', s * 0.01);
    c.fillStyle = '#ffd77a'; c.fillRect(-0.4 * s, -0.84 * s, 0.12 * s, 0.15 * s);
    c.strokeStyle = '#2c2f38'; c.lineWidth = s * 0.015; c.strokeRect(-0.4 * s, -0.84 * s, 0.12 * s, 0.15 * s);
    P.circ(c, -0.34 * s, -0.76 * s, 0.03 * s * (0.8 + 0.2 * Math.sin(t * 12)), '#fff6d6');
    A.nisse(c, s, { scale: 1.05, arm: h.cd > 0.45 ? -0.5 : 0.25, hat: col || '#d1262f', coat: '#8a6a4e', step });
    c.restore();
  };

  // ---------- the map: houses, trees, the storehouse, landmarks ----------
  const HOUSE = { red: ['#9c2a22', '#7a1e18'], yellow: ['#d6a63a', '#a87c22'], white: ['#e8e4da', '#bdb8ac'], barn: ['#8e2420', '#6e1a16'], cabin: ['#6a4a30', '#4f3420'] };
  // a house seen from above at a slant: w x d tiles of ground, the front wall facing down
  A.house = function (c, s, w, d, style, seed) {
    const [wall, dark] = HOUSE[style] || HOUSE.red;
    const W = w * s, D = d * s, H = 0.85 * s;
    c.save();
    P.ell(c, W / 2, D + 0.05 * s, W * 0.6, 0.18 * s, 'rgba(20,30,70,0.25)');
    // front wall
    c.fillStyle = wall; c.fillRect(0, D - H * 0.55, W, H * 0.55);
    c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = Math.max(1, s * 0.012);
    for (let x = 0.07 * s; x < W; x += 0.09 * s) { c.beginPath(); c.moveTo(x, D - H * 0.55); c.lineTo(x, D); c.stroke(); }
    if (style !== 'cabin') { c.fillStyle = '#f2eee6'; c.fillRect(0, D - H * 0.55, 0.05 * s, H * 0.55); c.fillRect(W - 0.05 * s, D - H * 0.55, 0.05 * s, H * 0.55); }
    // the roof: from the top of the front wall back to the ridge, thick with snow
    const ry = D - H * 0.55;
    c.fillStyle = dark; c.fillRect(0, 0, W, ry);
    const g = c.createLinearGradient(0, 0, 0, ry); g.addColorStop(0, '#dbe6f6'); g.addColorStop(0.55, '#f6f9ff'); g.addColorStop(1, '#e4ecf8');
    c.fillStyle = g; c.fillRect(-0.04 * s, -0.02 * s, W + 0.08 * s, ry + 0.02 * s);
    P.line(c, -0.04 * s, ry * 0.45, W + 0.04 * s, ry * 0.45, 'rgba(150,170,210,0.5)', Math.max(1, s * 0.02));
    // a snow overhang
    c.beginPath(); c.moveTo(-0.06 * s, ry); for (let x = 0; x <= W + 0.12 * s; x += 0.12 * s) c.quadraticCurveTo(x - 0.06 * s, ry + 0.07 * s, x, ry + 0.02 * s); c.lineTo(W + 0.06 * s, ry - 0.02 * s); c.lineTo(-0.06 * s, ry - 0.02 * s); c.closePath(); c.fillStyle = '#f6f9ff'; c.fill();
    // chimney
    if (style !== 'barn') { const cx = W * (0.25 + ((seed || 0) % 3) * 0.2); c.fillStyle = '#5c3a30'; c.fillRect(cx, ry * 0.2, 0.14 * s, 0.22 * s); P.snowcap(c, cx + 0.07 * s, ry * 0.2, 0.09 * s, 0.03 * s); }
    // windows (warm) and a door
    const wy = D - H * 0.42, ww = 0.16 * s, wh = 0.17 * s;
    const n = Math.max(1, Math.floor(w / 0.75));
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * W - ww / 2;
      if (style === 'barn' && i === Math.floor(n / 2)) continue;
      c.fillStyle = '#f2eee6'; c.fillRect(x - 0.02 * s, wy - 0.02 * s, ww + 0.04 * s, wh + 0.04 * s);
      c.fillStyle = style === 'barn' ? '#3a2a20' : '#ffcf6a'; c.fillRect(x, wy, ww, wh);
      if (style !== 'barn') { c.fillStyle = '#ffe9a8'; c.fillRect(x + ww * 0.1, wy + wh * 0.1, ww * 0.35, wh * 0.35); c.fillStyle = 'rgba(120,60,20,0.8)'; c.fillRect(x + ww * 0.47, wy, ww * 0.06, wh); c.fillRect(x, wy + wh * 0.47, ww, wh * 0.06); }
      P.snowcap(c, x + ww / 2, wy - 0.02 * s, ww * 0.55, 0.025 * s);
    }
    if (style === 'barn') { const bx = W / 2 - 0.25 * s; c.fillStyle = '#5a1410'; c.fillRect(bx, D - H * 0.48, 0.5 * s, H * 0.48); c.strokeStyle = '#f2eee6'; c.lineWidth = s * 0.03; c.strokeRect(bx, D - H * 0.48, 0.5 * s, H * 0.48); P.line(c, bx, D - H * 0.48, bx + 0.5 * s, D, '#f2eee6', s * 0.025); P.line(c, bx + 0.5 * s, D - H * 0.48, bx, D, '#f2eee6', s * 0.025); }
    else if (w > 1.5) { const dx = W * 0.82 - 0.08 * s; c.fillStyle = '#4a2a18'; c.fillRect(dx, D - 0.3 * s, 0.17 * s, 0.3 * s); }
    // a wreath on the door side
    if (style !== 'barn' && w > 1.5) { c.beginPath(); c.arc(W * 0.82, D - 0.36 * s, 0.05 * s, 0, TAU); c.strokeStyle = '#2f6a3a'; c.lineWidth = s * 0.025; c.stroke(); P.circ(c, W * 0.82, D - 0.31 * s, 0.015 * s, '#d02a3a'); }
    c.restore();
  };
  A.tree = function (c, s, k, seed) {
    const h = (0.95 + k * 0.5) * s, w = (0.36 + k * 0.12) * s;
    P.ell(c, 0, 0, w * 0.9, w * 0.3, 'rgba(20,30,70,0.25)');
    P.rect(c, -0.035 * s, -0.12 * s, 0.07 * s, 0.14 * s, '#4a3020');
    const tiers = 3;
    for (let i = 0; i < tiers; i++) {
      const y0 = -0.08 * s - i * h * 0.27, ww = w * (1 - i * 0.24), hh = h * 0.42;
      P.poly(c, [[-ww, y0], [ww, y0], [0, y0 - hh]], i % 2 ? '#1f4a36' : '#24553e');
      c.beginPath(); c.moveTo(-ww * 0.9, y0 - hh * 0.08); c.quadraticCurveTo(-ww * 0.3, y0 - hh * 0.32, 0, y0 - hh * 0.98); c.quadraticCurveTo(ww * 0.1, y0 - hh * 0.5, ww * 0.6, y0 - hh * 0.12); c.quadraticCurveTo(0, y0 - hh * 0.3, -ww * 0.9, y0 - hh * 0.08);
      c.fillStyle = '#eef4fc'; c.fill();
    }
  };
  A.stab = function (c, s) {
    // the storehouse on its posts, with a turf-and-snow roof and a lantern by the door
    const W = 1.5 * s, H = 0.95 * s;
    P.ell(c, 0, 0.05 * s, W * 0.62, 0.2 * s, 'rgba(20,30,70,0.3)');
    for (const x of [-W * 0.38, W * 0.38]) { P.rect(c, x - 0.05 * s, -0.32 * s, 0.1 * s, 0.32 * s, '#4a3020'); P.rect(c, x - 0.09 * s, -0.36 * s, 0.18 * s, 0.05 * s, '#5a3a24'); }
    c.fillStyle = '#7a4a26'; c.fillRect(-W / 2, -0.36 * s - H * 0.6, W, H * 0.6);
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = s * 0.012;
    for (let y = -0.36 * s - H * 0.6 + 0.08 * s; y < -0.36 * s; y += 0.1 * s) { c.beginPath(); c.moveTo(-W / 2, y); c.lineTo(W / 2, y); c.stroke(); }
    // the door with carved posts
    c.fillStyle = '#3a2214'; c.fillRect(-0.16 * s, -0.36 * s - H * 0.48, 0.32 * s, H * 0.48);
    c.strokeStyle = '#d6a63a'; c.lineWidth = s * 0.02; c.strokeRect(-0.16 * s, -0.36 * s - H * 0.48, 0.32 * s, H * 0.48);
    // a bit of a cookie jar shining through the door
    P.circ(c, 0.05 * s, -0.36 * s - H * 0.2, 0.06 * s, '#d79a4a');
    // the roof
    const ry = -0.36 * s - H * 0.6;
    P.poly(c, [[-W * 0.62, ry + 0.04 * s], [W * 0.62, ry + 0.04 * s], [W * 0.5, ry - 0.48 * s], [-W * 0.5, ry - 0.48 * s]], '#3a2a1e');
    P.poly(c, [[-W * 0.64, ry], [W * 0.64, ry], [W * 0.5, ry - 0.5 * s], [-W * 0.5, ry - 0.5 * s]], '#f2f6fe');
    P.line(c, -W * 0.5, ry - 0.5 * s, W * 0.5, ry - 0.5 * s, '#d8e2f2', s * 0.03);
    // the steps
    for (let i = 0; i < 3; i++) P.rect(c, -0.2 * s + i * 0.02 * s, -0.1 * s * i - 0.04 * s, 0.4 * s - i * 0.04 * s, 0.04 * s, '#5a3a24');
  };
  A.lamp = function (c, s) {
    P.ell(c, 0, 0, 0.12 * s, 0.04 * s, 'rgba(20,30,70,0.25)');
    P.rect(c, -0.025 * s, -1.0 * s, 0.05 * s, 1.0 * s, '#262a33');
    P.poly(c, [[-0.1 * s, -1.0 * s], [0.1 * s, -1.0 * s], [0.06 * s, -1.18 * s], [-0.06 * s, -1.18 * s]], '#fff2c0');
    P.poly(c, [[-0.12 * s, -1.18 * s], [0.12 * s, -1.18 * s], [0, -1.28 * s]], '#262a33');
    P.snowcap(c, 0, -1.22 * s, 0.09 * s, 0.03 * s);
  };
  A.grave = function (c, s) {
    P.ell(c, 0, 0.02 * s, 0.16 * s, 0.05 * s, 'rgba(20,30,70,0.25)');
    c.beginPath(); c.moveTo(-0.12 * s, 0); c.lineTo(-0.12 * s, -0.28 * s); c.arc(0, -0.28 * s, 0.12 * s, Math.PI, 0); c.lineTo(0.12 * s, 0); c.closePath(); c.fillStyle = '#7f8796'; c.fill();
    P.line(c, 0, -0.32 * s, 0, -0.12 * s, '#5e6573', s * 0.02); P.line(c, -0.06 * s, -0.25 * s, 0.06 * s, -0.25 * s, '#5e6573', s * 0.02);
    P.snowcap(c, 0, -0.38 * s, 0.1 * s, 0.035 * s);
    P.circ(c, 0.07 * s, -0.04 * s, 0.03 * s, '#ffd77a');
  };
  // Nidarosdomen's west front: two towers, the rose window, rows of figures, a green roof behind
  A.cathedral = function (c, s) {
    const W = 8.6 * s, H = 4.2 * s;
    c.save();
    P.ell(c, 0, 0.1 * s, W * 0.55, 0.35 * s, 'rgba(20,30,70,0.3)');
    P.poly(c, [[-W * 0.42, -H * 0.72], [W * 0.42, -H * 0.72], [W * 0.36, -H], [-W * 0.36, -H]], '#4f7a6a');
    P.poly(c, [[-W * 0.42, -H * 0.72], [W * 0.42, -H * 0.72], [W * 0.38, -H * 0.84], [-W * 0.38, -H * 0.84]], '#f2f6fe');
    c.fillStyle = P.grad(c, 0, -H * 0.75, 0, 0, [[0, '#9aa0ae'], [1, '#6c7282']]);
    c.fillRect(-W * 0.34, -H * 0.75, W * 0.68, H * 0.75);
    for (const x of [-W * 0.42, W * 0.27]) {
      c.fillStyle = '#7d8494'; c.fillRect(x, -H * 0.95, W * 0.15, H * 0.95);
      P.poly(c, [[x - 0.05 * s, -H * 0.95], [x + W * 0.15 + 0.05 * s, -H * 0.95], [x + W * 0.075, -H * 1.22]], '#4f7a6a');
      P.snowcap(c, x + W * 0.075, -H * 1.05, W * 0.05, 0.08 * s);
      for (let i = 0; i < 3; i++) { c.fillStyle = '#ffcf6a'; c.fillRect(x + W * 0.055, -H * (0.85 - i * 0.22), W * 0.04, H * 0.1); }
    }
    // rows of saints in niches
    for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) {
      const x = -W * 0.3 + i * W * 0.075, y = -H * (0.68 - r * 0.15);
      c.fillStyle = '#5c6272'; c.fillRect(x, y, W * 0.05, H * 0.11);
      P.circ(c, x + W * 0.025, y + H * 0.03, 0.06 * s, '#c8ccd6');
    }
    // the rose window, glowing
    const rg = c.createRadialGradient(0, -H * 0.62, 0, 0, -H * 0.62, H * 0.17);
    rg.addColorStop(0, '#fff3c0'); rg.addColorStop(0.5, '#ff9a4a'); rg.addColorStop(1, '#a8323a');
    P.circ(c, 0, -H * 0.62, H * 0.16, '#3a3f4e'); P.circ(c, 0, -H * 0.62, H * 0.14, rg);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; P.line(c, 0, -H * 0.62, Math.cos(a) * H * 0.14, -H * 0.62 + Math.sin(a) * H * 0.14, 'rgba(60,40,40,0.7)', s * 0.03); }
    // the door
    c.fillStyle = '#3a2a22'; c.beginPath(); c.moveTo(-0.45 * s, 0); c.lineTo(-0.45 * s, -0.8 * s); c.arc(0, -0.8 * s, 0.45 * s, Math.PI, 0); c.lineTo(0.45 * s, 0); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,200,110,0.5)'; c.fillRect(-0.04 * s, -1.0 * s, 0.08 * s, 1.0 * s);
    c.restore();
  };
  // Kristiansten: star-shaped walls of grey stone with snow, the white keep in the middle
  A.fort = function (c, s, r) {
    const R = r * s;
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, q = i % 2 ? R * 0.68 : R; pts.push([Math.cos(a) * q, Math.sin(a) * q * 0.8]); }
    c.save();
    P.poly(c, pts.map(([x, y]) => [x, y + 0.18 * s]), 'rgba(20,30,70,0.22)');
    P.poly(c, pts, '#8d95a4');
    P.poly(c, pts.map(([x, y]) => [x * 0.93, y * 0.93 - 0.05 * s]), '#eef3fb');
    P.poly(c, pts.map(([x, y]) => [x * 0.86, y * 0.86]), '#d9e2f0');
    c.restore();
  };
  A.keep = function (c, s) {
    const W = 1.6 * s;
    P.ell(c, 0, 0.04 * s, W * 0.55, 0.14 * s, 'rgba(20,30,70,0.3)');
    c.fillStyle = '#ece8e0'; c.fillRect(-W / 2, -0.75 * s, W, 0.75 * s);
    for (let i = 0; i < 3; i++) { c.fillStyle = '#ffcf6a'; c.fillRect(-W / 2 + 0.18 * s + i * 0.48 * s, -0.55 * s, 0.16 * s, 0.2 * s); }
    P.poly(c, [[-W * 0.56, -0.75 * s], [W * 0.56, -0.75 * s], [W * 0.4, -1.1 * s], [-W * 0.4, -1.1 * s]], '#f2f6fe');
    c.fillStyle = '#d8d2c6'; c.fillRect(-0.15 * s, -1.45 * s, 0.3 * s, 0.4 * s);
    P.poly(c, [[-0.2 * s, -1.45 * s], [0.2 * s, -1.45 * s], [0, -1.7 * s]], '#a83a2a');
    P.line(c, 0, -1.7 * s, 0, -1.95 * s, '#333', s * 0.02);
    P.poly(c, [[0, -1.95 * s], [0.22 * s, -1.9 * s], [0, -1.84 * s]], '#c8102e');
    P.rect(c, 0.04 * s, -1.92 * s, 0.03 * s, 0.07 * s, '#fff');
  };
  A.island = function (c, s, r) {
    P.ell(c, 0, 0, r * s, r * 0.7 * s, '#c8d4e6');
    P.ell(c, 0, -0.06 * s, r * 0.9 * s, r * 0.6 * s, '#eef3fb');
    // the round tower of Munkholmen
    c.fillStyle = '#9aa0ae'; P.ell(c, 0, -0.1 * s, 0.55 * s, 0.25 * s, '#8a90a0'); c.fillRect(-0.55 * s, -0.55 * s, 1.1 * s, 0.45 * s);
    P.ell(c, 0, -0.55 * s, 0.55 * s, 0.25 * s, '#eef3fb');
    for (let i = 0; i < 4; i++) { c.fillStyle = '#ffcf6a'; c.fillRect(-0.4 * s + i * 0.26 * s, -0.4 * s, 0.07 * s, 0.1 * s); }
  };
  A.statue = A.statue;
  A.column = function (c, s) {
    // the tall column on the square with a figure on top, and a snowy round base
    P.ell(c, 0, 0.05 * s, 0.8 * s, 0.3 * s, 'rgba(20,30,70,0.28)');
    P.ell(c, 0, 0, 0.75 * s, 0.28 * s, '#9aa0ae'); P.ell(c, 0, -0.08 * s, 0.68 * s, 0.24 * s, '#eef3fb');
    c.fillStyle = P.grad(c, -0.14 * s, 0, 0.14 * s, 0, [[0, '#a8aebb'], [1, '#6c7282']]);
    c.fillRect(-0.14 * s, -3.0 * s, 0.28 * s, 2.95 * s);
    P.rect(c, -0.2 * s, -3.05 * s, 0.4 * s, 0.1 * s, '#8a90a0');
    A.nisse(c, s, { scale: 0.9, arm: 1.2, hat: '#556070', coat: '#6c7282', beard: false });
  };
})();
