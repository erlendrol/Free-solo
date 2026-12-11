'use strict';
/* Procedural playfield art, painted with Canvas 2D in table units at any resolution:
   a static base layer (horizontal strips), over-the-ball sprites (ramps, wireforms, apron) and sprites
   for everything that moves or lights up. Built for the current scale and rebuilt on resize. */
(function () {
  const G = window.G;
  const FONT = '"Roboto Condensed","sans-serif-condensed","Arial Narrow","DejaVu Sans Condensed","Liberation Sans Narrow",sans-serif';

  // ---------- colour helpers ----------
  const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; };
  const mix = (h1, h2, t) => { const a = hexRgb(h1), b = hexRgb(h2); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  G.shadeHex = function (hex, f) { return f < 0 ? mix(hex, '#000000', -f) : mix(hex, '#ffffff', f); };
  G.rgba = rgba; G.mixHex = mix;

  // deterministic random numbers so the art is identical at every scale
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  G.hash2 = hash;

  const FAM = {
    red: ['#3a0710', '#ff2d4a', '#ffd0d6'], gold: ['#3a2606', '#ffb428', '#fff3c2'], blue: ['#08163e', '#3d8bff', '#d6e8ff'],
    green: ['#062a16', '#2ee070', '#d2ffd8'], white: ['#262a36', '#eef2ff', '#ffffff'], purple: ['#22093e', '#b45cff', '#f0dcff'],
    cyan: ['#06303a', '#3ee0ff', '#d8fbff'], orange: ['#3a1a04', '#ff8a1e', '#ffe0b8'],
  };
  G.FAM = FAM;

  // ---------- a full-table layer split into strips (keeps every canvas well inside GPU texture limits) ----------
  // 512 px strips: a frame only references the strips it needs (with 1024 px, Chrome flushed the canvas mid-frame
  // once the viaduct sprites were added, see the økt 13 log)
  class Layer {
    constructor(s, paint) {
      this.s = s;
      const T = G.TABLE, W = T.W, H = T.H + 20;
      // strips are whole device pixels tall, so every strip edge and every blit is pixel-exact (no seams, no resampling)
      const stripPx = 512, totalPx = Math.ceil(H * s), wPx = Math.ceil(W * s);
      this.strips = [];
      for (let p0 = 0; p0 < totalPx; p0 += stripPx) {
        const hp = Math.min(stripPx, totalPx - p0);
        const [cv, x] = G.makeCanvas(wPx, hp);
        x.imageSmoothingEnabled = true;
        x.setTransform(s, 0, 0, s, 0, -p0);
        paint(x, p0 / s, (p0 + hp) / s);
        this.strips.push({ cv, y0: p0 / s, h: hp / s, w: wPx / s });
      }
    }
    draw(ctx, y0, y1) {
      for (const st of this.strips) {
        if (st.y0 + st.h < y0 || st.y0 > y1) continue;
        ctx.drawImage(st.cv, 0, st.y0, st.w, st.h);
      }
    }
  }

  // a sprite: canvas with its own scale, drawn in table units (x, y = top-left in units)
  function sprite(x0, y0, w, h, s, draw, snap) {
    if (snap) { const fx = Math.floor(x0 * s) / s, fy = Math.floor(y0 * s) / s; w += x0 - fx; h += y0 - fy; x0 = fx; y0 = fy; }
    const [cv, x] = G.makeCanvas(Math.ceil(w * s) + 2, Math.ceil(h * s) + 2);
    x.imageSmoothingEnabled = true;
    x.setTransform(s, 0, 0, s, -x0 * s + 1, -y0 * s + 1);
    draw(x);
    return { cv, x: x0 - 1 / s, y: y0 - 1 / s, w: cv.width / s, h: cv.height / s };
  }
  const drawSpr = (ctx, sp, dx, dy) => ctx.drawImage(sp.cv, sp.x + (dx || 0), sp.y + (dy || 0), sp.w, sp.h);
  G.drawSpr = drawSpr;

  // ---------- painting helpers (all in table units) ----------
  let S = 1, RETRO = false;
  function path(ctx, pts, close) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); if (close) ctx.closePath(); }
  function blurShadow(ctx, blur, dx, dy, col) { ctx.shadowColor = col || 'rgba(0,0,12,0.55)'; ctx.shadowBlur = blur * S; ctx.shadowOffsetX = dx * S; ctx.shadowOffsetY = dy * S; }
  function noShadow(ctx) { ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
  function stroke(ctx, pts, w, col, cap) { path(ctx, pts); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = cap || 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }
  function disc(ctx, x, y, r, col) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); }
  function radial(ctx, x, y, r, stops) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); for (const [o, c] of stops) g.addColorStop(o, c); return g; }
  function linear(ctx, x0, y0, x1, y1, stops) { const g = ctx.createLinearGradient(x0, y0, x1, y1); for (const [o, c] of stops) g.addColorStop(o, c); return g; }
  function glowDot(ctx, x, y, r, col, a) { ctx.fillStyle = radial(ctx, x, y, r, [[0, rgba(col, a)], [1, rgba(col, 0)]]); ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  // chrome rail: dark edge, metal body, bright highlight slightly up-left
  function chrome(ctx, pts, w) {
    stroke(ctx, pts, w + 0.9, '#0b0d16');
    stroke(ctx, pts, w, '#7c859e');
    ctx.save(); ctx.translate(-w * 0.12, -w * 0.18); stroke(ctx, pts, w * 0.45, '#e9eefc'); ctx.restore();
    ctx.save(); ctx.translate(w * 0.1, w * 0.16); stroke(ctx, pts, w * 0.18, 'rgba(40,46,70,0.6)'); ctx.restore();
  }
  // crisp label: system font (modern) or the pixel font (1992)
  function label(ctx, text, x, y, size, col, opts) {
    opts = opts || {};
    if (RETRO) {
      if (opts.retro === false) return;
      if (opts.retroText) text = opts.retroText;
      let small = size < 6.5;
      if (opts.maxW && !small && G.font.width(text, 1, false) > opts.maxW) small = true;
      if (opts.maxW && G.font.width(text, 1, true) > opts.maxW) return;
      const w = G.font.width(text, 1, small), h = small ? 5 : 7;
      const F = small ? G.font.small : G.font.big;
      let cx = Math.round(opts.align === 'left' ? x : x - w / 2), cy = Math.round(y - h / 2);
      ctx.fillStyle = col;
      for (const ch of String(text).toUpperCase()) {
        const g = F.glyph(ch);
        if (g) for (let r = 0; r < g.length; r++) for (let k = 0; k < g[r].length; k++) if (g[r][k]) ctx.fillRect(cx + k, cy + r, 1, 1);
        cx += F.adv;
      }
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    if (opts.rot) ctx.rotate(opts.rot);
    ctx.font = (opts.weight || 700) + ' ' + size + 'px ' + FONT;
    ctx.textAlign = opts.align || 'center';
    ctx.textBaseline = 'middle';
    if (opts.spacing) try { ctx.letterSpacing = opts.spacing + 'px'; } catch (e) { /* ignore */ }
    if (opts.outline) { ctx.lineWidth = opts.outline; ctx.strokeStyle = opts.outlineCol || 'rgba(0,0,10,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(text, 0, 0); }
    ctx.fillStyle = col;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  G.artLabel = (ctx, text, x, y, size, col, opts) => { const r = RETRO; RETRO = G.retro(); label(ctx, text, x, y, size, col, opts); RETRO = r; };

  // a small tileable noise texture for snow grain
  let noiseCv = null;
  function noisePattern(ctx) {
    if (!noiseCv) {
      const n = 96;
      const [cv, x] = G.makeCanvas(n, n);
      const img = x.createImageData(n, n);
      const r = rng(77);
      for (let i = 0; i < n * n; i++) {
        const v = r();
        const o = i * 4;
        if (v > 0.985) { img.data[o] = 230; img.data[o + 1] = 240; img.data[o + 2] = 255; img.data[o + 3] = 150; }
        else { const d = r() < 0.5 ? 255 : 0; img.data[o] = d; img.data[o + 1] = d; img.data[o + 2] = d; img.data[o + 3] = Math.round(r() * 16); }
      }
      x.putImageData(img, 0, 0);
      noiseCv = cv;
    }
    const p = ctx.createPattern(noiseCv, 'repeat');
    try { p.setTransform(new DOMMatrix([0.35, 0, 0, 0.35, 0, 0])); } catch (e) { /* ignore */ }
    return p;
  }

  // ---------- shared geometry ----------
  const ridgeFar = (x) => 126 + 10 * Math.sin(x * 0.045 + 0.7) + 6 * Math.sin(x * 0.12 + 2.1) + 3 * Math.sin(x * 0.31);
  const ridgeNear = (x) => 150 + 7 * Math.sin(x * 0.03 + 2.0) + 4 * Math.sin(x * 0.09 + 0.4);
  // the river Nidelva crosses the town under the bridge
  const riverY = (x) => 318 - x * 0.42 + 6 * Math.sin(x * 0.05);
  function playfieldPath(ctx) {
    const T = G.TABLE;
    path(ctx, [[8, 900], ...T.top, [248, 900]], true);
  }

  // ---------- lamps (inserts) ----------
  const LAMPS = [
    { id: 'laneJ', x: 96, y: 58, kind: 'round', r: 3.6, col: 'gold' },
    { id: 'laneU', x: 120, y: 58, kind: 'round', r: 3.6, col: 'gold' },
    { id: 'laneL', x: 144, y: 58, kind: 'round', r: 3.6, col: 'gold' },
    // NORDLYS on the tree
    { id: 'n0', x: 112, y: 598, kind: 'round', r: 4, col: 'red', label: 'N' },
    { id: 'n1', x: 129, y: 608, kind: 'round', r: 4, col: 'gold', label: 'O' },
    { id: 'n2', x: 106, y: 621, kind: 'round', r: 4, col: 'blue', label: 'R' },
    { id: 'n3', x: 134, y: 633, kind: 'round', r: 4, col: 'green', label: 'D' },
    { id: 'n4', x: 102, y: 647, kind: 'round', r: 4, col: 'gold', label: 'L' },
    { id: 'n5', x: 126, y: 656, kind: 'round', r: 4, col: 'red', label: 'Y' },
    { id: 'n6', x: 145, y: 667, kind: 'round', r: 4, col: 'blue', label: 'S' },
    { id: 'star', x: 120, y: 572, kind: 'star', r: 7, col: 'gold' },
    // modes
    { id: 'mode0', x: 106, y: 522, kind: 'rect', w: 13, h: 10, col: 'red', label: 'HUNT', icon: 'gift' },
    { id: 'mode1', x: 120, y: 522, kind: 'rect', w: 13, h: 10, col: 'green', label: 'RIDE', icon: 'sleigh' },
    { id: 'mode2', x: 134, y: 522, kind: 'rect', w: 13, h: 10, col: 'blue', label: 'JUMP', icon: 'ski' },
    { id: 'mode3', x: 148, y: 522, kind: 'rect', w: 13, h: 10, col: 'gold', label: 'RUSH', icon: 'house' },
    { id: 'mode4', x: 162, y: 522, kind: 'rect', w: 13, h: 10, col: 'orange', label: 'TRAM', icon: 'tram' },
    // Gråkallbanen: arrow, jackpot, the three stops; R-E-N at the stable
    { id: 'tramArrow', x: 91, y: 497, kind: 'arrow', r: 5.5, col: 'orange', ang: -90 },
    { id: 'tramJackpot', x: 91, y: 508.5, kind: 'rect', w: 15, h: 5, col: 'red', label: 'JP' },
    { id: 'stop0', x: 86, y: 517, kind: 'round', r: 2.3, col: 'gold' },
    { id: 'stop1', x: 91, y: 520, kind: 'round', r: 2.3, col: 'gold' },
    { id: 'stop2', x: 96, y: 517, kind: 'round', r: 2.3, col: 'orange' },
    { id: 'sleighLamp', x: 91, y: 529, kind: 'star', r: 4.2, col: 'red' },
    { id: 'renArrow', x: 179, y: 364, kind: 'arrow', r: 5, col: 'red', ang: -25, label: 'R-E-N', retroLabel: 'REN', lx: 182, ly: 374 },
    { id: 'ren0', x: 183, y: 338, kind: 'round', r: 2.2, col: 'red' },
    { id: 'ren1', x: 187, y: 350, kind: 'round', r: 2.2, col: 'red' },
    { id: 'ren2', x: 191, y: 362, kind: 'round', r: 2.2, col: 'red' },
    // shots
    { id: 'skiArrow', x: 63, y: 559, kind: 'arrow', r: 6, col: 'blue', ang: -90, label: 'SKI JUMP', retroLabel: 'JUMP', lx: 67, ly: 568.5 },
    { id: 'skiJackpot', x: 63, y: 579, kind: 'rect', w: 30, h: 7, col: 'red', label: 'JACKPOT' },
    { id: 'loopArrow', x: 21, y: 592, kind: 'arrow', r: 5.5, col: 'green', ang: -90 },
    { id: 'extraBall', x: 21, y: 606, kind: 'round', r: 4, col: 'red', label: 'EB' },
    { id: 'bridgeArrow', x: 168, y: 480, kind: 'arrow', r: 5.5, col: 'red', ang: -90 },
    { id: 'bridgeJackpot', x: 164, y: 495, kind: 'rect', w: 22, h: 6, col: 'red', label: 'JACKPOT' },
    { id: 'chimneyArrow', x: 187, y: 503, kind: 'arrow', r: 5.5, col: 'gold', ang: -62 },
    { id: 'lockArrow', x: 118, y: 222, kind: 'arrow', r: 6, col: 'purple', ang: 197, label: 'LOCK', lx: 121, ly: 232 },
    { id: 'super', x: 124, y: 243, kind: 'rect', w: 22, h: 6, col: 'purple', label: 'SUPER' },
    { id: 'lock1', x: 70, y: 222, kind: 'round', r: 3, col: 'purple' },
    { id: 'lock2', x: 78, y: 223, kind: 'round', r: 3, col: 'purple' },
    { id: 'snowArrow', x: 137, y: 338, kind: 'arrow', r: 5.5, col: 'cyan', ang: -40, label: 'SNOWBALL', lx: 128, ly: 348 },
    { id: 'drop1', x: 195, y: 538, kind: 'round', r: 2.8, col: 'red' },
    { id: 'drop2', x: 203, y: 549, kind: 'round', r: 2.8, col: 'gold' },
    { id: 'drop3', x: 211, y: 560, kind: 'round', r: 2.8, col: 'green' },
    { id: 'bell0', x: 109, y: 469, kind: 'round', r: 2.8, col: 'gold' },
    { id: 'bell1', x: 121.5, y: 469, kind: 'round', r: 2.8, col: 'gold' },
    { id: 'bell2', x: 134, y: 469, kind: 'round', r: 2.8, col: 'gold' },
    { id: 'kTarget', x: 52, y: 566, kind: 'round', r: 2.6, col: 'green' },
    { id: 'x2', x: 96, y: 706, kind: 'round', r: 4.2, col: 'blue', label: '2X' },
    { id: 'x3', x: 108, y: 710, kind: 'round', r: 4.2, col: 'blue', label: '3X' },
    { id: 'x4', x: 120, y: 712, kind: 'round', r: 4.2, col: 'blue', label: '4X' },
    { id: 'x5', x: 132, y: 710, kind: 'round', r: 4.2, col: 'blue', label: '5X' },
    { id: 'x6', x: 144, y: 706, kind: 'round', r: 4.2, col: 'blue', label: '6X' },
    { id: 'shootAgain', x: 120, y: 793, kind: 'rect', w: 44, h: 9, col: 'red', label: 'SHOOT AGAIN' },
    { id: 'kickback', x: 16, y: 790, kind: 'arrow', r: 4, col: 'green', ang: -90, label: 'KICK', lx: 16, ly: 800 },
    { id: 'inL', x: 32, y: 731, kind: 'round', r: 2.6, col: 'white' },
    { id: 'inR', x: 208, y: 731, kind: 'round', r: 2.6, col: 'white' },
    { id: 'ulLane', x: 47, y: 318, kind: 'round', r: 2.6, col: 'red' },
    { id: 'urLane', x: 218, y: 226, kind: 'round', r: 2.6, col: 'gold' },
  ];
  const FLASHERS = [
    { id: 'flSki', x: 80, y: 447, col: 'blue' },
    { id: 'flCabin', x: 229, y: 434, col: 'red' },
    { id: 'flTop', x: 204, y: 181, col: 'gold' },
    { id: 'flLeft', x: 34, y: 171, col: 'green' },
    { id: 'flTram', x: 203, y: 150, col: 'orange' },
  ];

  function lampPath(ctx, L, grow) {
    const g = grow || 0;
    ctx.beginPath();
    if (L.kind === 'round') ctx.arc(L.x, L.y, L.r + g, 0, Math.PI * 2);
    else if (L.kind === 'rect') {
      const w = L.w + g * 2, h = L.h + g * 2, x = L.x - w / 2, y = L.y - h / 2, r = Math.min(2, h / 2);
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    } else if (L.kind === 'arrow') {
      const a = (L.ang * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), r = L.r + g;
      const P = (u, v) => [L.x + u * ca - v * sa, L.y + u * sa + v * ca];
      const pts = [P(r, 0), P(-r * 0.7, r * 0.72), P(-r * 0.35, 0), P(-r * 0.7, -r * 0.72)];
      ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
    } else if (L.kind === 'star') {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, r = (i % 2 ? L.r * 0.45 : L.r) + g;
        const px = L.x + Math.cos(a) * r, py = L.y + Math.sin(a) * r;
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.closePath();
    }
  }
  function lampBounds(L) { const r = L.kind === 'rect' ? Math.max(L.w, L.h) / 2 + 1 : L.r + 1; return [L.x - r - 1, L.y - r - 1, r * 2 + 2, r * 2 + 2]; }
  function lampIcon(ctx, L, col) {
    ctx.save();
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 0.6;
    const x = L.x, y = L.y - 1.2;
    if (L.icon === 'gift') { ctx.fillRect(x - 2.2, y - 1.2, 4.4, 3); ctx.clearRect && null; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 0.4, y - 1.2, 0.8, 3); ctx.fillRect(x - 2.2, y - 0.2, 4.4, 0.6); }
    else if (L.icon === 'sleigh') { ctx.beginPath(); ctx.moveTo(x - 3, y + 1.2); ctx.lineTo(x + 3, y + 1.2); ctx.quadraticCurveTo(x + 3.6, y + 0.6, x + 3, y - 0.2); ctx.stroke(); ctx.fillRect(x - 2, y - 1.4, 3.4, 2); }
    else if (L.icon === 'ski') { ctx.beginPath(); ctx.moveTo(x - 3, y - 1.6); ctx.lineTo(x + 3, y + 1.6); ctx.stroke(); disc(ctx, x - 0.4, y - 1.6, 0.8, col); }
    else if (L.icon === 'tram') { ctx.fillRect(x - 2.6, y - 1.2, 5.2, 2.6); ctx.fillRect(x - 0.3, y - 2.6, 0.6, 1.4); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x - 2, y - 0.7, 1.2, 0.9); ctx.fillRect(x - 0.1, y - 0.7, 1.2, 0.9); ctx.fillRect(x + 1.6, y - 0.7, 0.7, 0.9); }
    else if (L.icon === 'house') { ctx.beginPath(); ctx.moveTo(x - 2.4, y); ctx.lineTo(x, y - 2); ctx.lineTo(x + 2.4, y); ctx.lineTo(x + 2.4, y + 1.8); ctx.lineTo(x - 2.4, y + 1.8); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  // unlit insert painted into the playfield
  function paintLampOff(ctx, L) {
    const f = FAM[L.col];
    ctx.save();
    // dark rim + recessed glass
    lampPath(ctx, L, 0.7); ctx.fillStyle = 'rgba(4,6,16,0.85)'; ctx.fill();
    lampPath(ctx, L);
    ctx.fillStyle = radial(ctx, L.x - 1, L.y - 1.5, (L.r || L.w / 2) * 1.6, [[0, mix(f[0], f[1], 0.32)], [0.7, f[0]], [1, mix(f[0], '#000000', 0.3)]]);
    ctx.fill();
    // a faint reflection
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(L.x - 10, L.y - 10, 20, 9.2);
    ctx.restore();
    const lc = mix(f[1], '#000000', 0.25);
    if (L.label && (L.kind === 'round' || L.kind === 'rect') && !L.icon) label(ctx, L.label, L.x, L.y + 0.2, L.kind === 'rect' ? Math.min(5.2, L.h * 0.75) : L.r * 1.25, lc);
    if (L.icon) { lampIcon(ctx, L, lc); label(ctx, L.label, L.x, L.y + 3.2, 3, lc, { retro: false }); }
    if (L.label && L.kind === 'arrow') label(ctx, L.label, L.lx, L.ly, 4.4, '#cfe0ff', { outline: 1.2, retroText: L.retroLabel });
  }
  // lit insert sprite
  function makeLampOn(L, s) {
    const f = FAM[L.col];
    const [bx, by, bw, bh] = lampBounds(L);
    return sprite(bx, by, bw, bh, s, (ctx) => {
      lampPath(ctx, L);
      ctx.fillStyle = radial(ctx, L.x - 0.8, L.y - 1, (L.r || L.w / 2) * 1.4, [[0, f[2]], [0.45, f[1]], [1, mix(f[1], '#000000', 0.25)]]);
      ctx.fill();
      ctx.save(); lampPath(ctx, L); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(L.x - 10, L.y - 10, 20, 9.4); ctx.restore();
      const dark = mix(f[0], '#000000', 0.2);
      if (L.label && (L.kind === 'round' || L.kind === 'rect') && !L.icon) label(ctx, L.label, L.x, L.y + 0.2, L.kind === 'rect' ? Math.min(5.2, L.h * 0.75) : L.r * 1.25, dark);
      if (L.icon) { lampIcon(ctx, L, dark); label(ctx, L.label, L.x, L.y + 3.2, 3, dark, { retro: false }); }
    });
  }
  function makeGlow(col, s, r) {
    const f = FAM[col] || FAM.white;
    return sprite(-r, -r, r * 2, r * 2, s, (ctx) => {
      ctx.fillStyle = radial(ctx, 0, 0, r, [[0, rgba(f[2], 0.9)], [0.18, rgba(f[1], 0.55)], [0.5, rgba(f[1], 0.16)], [1, rgba(f[1], 0)]]);
      ctx.fillRect(-r, -r, r * 2, r * 2);
    });
  }

  // =====================================================================
  //   THE PLAYFIELD (base layer)
  // =====================================================================
  function paintBase(ctx, y0, y1) {
    const T = G.TABLE;
    const vis = (a, b) => b >= y0 - 4 && a <= y1 + 4;
    // ---- cabinet wood around the playfield ----
    ctx.fillStyle = linear(ctx, 0, 0, 256, 0, [[0, '#1a0c06'], [0.03, '#3b1f0f'], [0.5, '#2a150a'], [0.97, '#3b1f0f'], [1, '#160a04']]);
    ctx.fillRect(0, y0 - 2, 256, y1 - y0 + 4);
    const r0 = rng(5);
    for (let i = 0; i < 90; i++) {
      const x = r0() * 256, w = 0.2 + r0() * 0.6;
      ctx.fillStyle = `rgba(${r0() < 0.5 ? '90,50,25' : '10,4,2'},${0.15 + r0() * 0.25})`;
      ctx.fillRect(x, y0 - 2, w, y1 - y0 + 4);
    }
    ctx.save();
    playfieldPath(ctx);
    ctx.clip();
    paintGround(ctx, vis);
    if (vis(20, 175)) paintSky(ctx);
    if (vis(172, 420)) paintTown(ctx);
    if (vis(400, 600)) paintHill(ctx);
    if (vis(560, 700)) { paintTree(ctx); paintPoster(ctx); paintFootballer(ctx); }
    if (vis(420, 570)) { paintBellStand(ctx); paintCabin(ctx); }
    if (vis(96, 250)) paintCathedral(ctx);
    if (vis(312, 378)) paintStable(ctx);
    paintLaneFloor(ctx, vis);
    // inserts
    for (const L of LAMPS) { const [, by, , bh] = lampBounds(L); if (vis(by - 6, by + bh + 12)) paintLampOff(ctx, L); }
    paintLabels(ctx, vis);
    // structures casting shadows: walls, posts, plastics
    paintWalls(ctx, vis);
    if (vis(440, 560)) paintSkiInrun(ctx);
    paintSlings(ctx, vis);
    paintPosts(ctx, vis);
    // gloss over the whole playfield (light from the top)
    ctx.fillStyle = linear(ctx, 0, 0, 256, 0, [[0, 'rgba(0,0,10,0.35)'], [0.06, 'rgba(0,0,10,0)'], [0.94, 'rgba(0,0,10,0)'], [1, 'rgba(0,0,10,0.35)']]);
    ctx.fillRect(0, y0, 256, y1 - y0);
    ctx.restore();
    // outer rail on top of the edge shading
    const outer = T.walls.find((w) => w.id === 'outer');
    blurShadow(ctx, 2.5, 1.2, 1.8);
    chrome(ctx, outer.pts.slice(0, -3), 3.6);
    noShadow(ctx);
    chrome(ctx, outer.pts.slice(-4), 3.2);
  }

  function paintGround(ctx, vis) {
    // night snow: deep blue at the top of the town, brighter towards the player, with soft drifts
    ctx.fillStyle = linear(ctx, 0, 140, 0, 900, [[0, '#18275a'], [0.18, '#1d3170'], [0.45, '#22397c'], [0.75, '#26428a'], [1, '#1b2c62']]);
    ctx.fillRect(0, 140, 256, 760);
    const r = rng(11);
    for (let i = 0; i < 140; i++) {
      const x = r() * 256, y = 160 + r() * 730, rr = 8 + r() * 30, light = r() < 0.55;
      if (!vis(y - rr, y + rr)) continue;
      ctx.fillStyle = radial(ctx, x, y, rr, [[0, light ? 'rgba(150,180,255,0.10)' : 'rgba(5,10,40,0.16)'], [1, 'rgba(0,0,0,0)']]);
      ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
    // snow grain + sparkles
    ctx.fillStyle = noisePattern(ctx);
    ctx.fillRect(0, 150, 256, 750);
    const r2 = rng(23);
    for (let i = 0; i < 260; i++) {
      const x = r2() * 256, y = 170 + r2() * 720, a = 0.25 + r2() * 0.5;
      if (!vis(y, y)) continue;
      ctx.fillStyle = `rgba(220,235,255,${a})`;
      ctx.fillRect(x, y, 0.5, 0.5);
    }
    // warm pools of light from lamp posts around the town
    for (const [x, y, rr] of [[150, 380, 36], [60, 470, 30], [200, 640, 34], [40, 660, 30], [120, 760, 40]]) {
      if (vis(y - rr, y + rr)) { ctx.fillStyle = radial(ctx, x, y, rr, [[0, 'rgba(255,190,110,0.10)'], [1, 'rgba(255,190,110,0)']]); ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
    }
  }

  function paintSky(ctx) {
    // sky gradient down to the ridges
    ctx.fillStyle = linear(ctx, 0, 20, 0, 168, [[0, '#03040f'], [0.45, '#08103a'], [0.8, '#122259'], [1, '#18275a']]);
    ctx.fillRect(0, 16, 256, 150);
    const r = rng(3);
    for (let i = 0; i < 120; i++) {
      const x = 10 + r() * 236, y = 24 + r() * 100, b = r();
      ctx.fillStyle = `rgba(220,230,255,${0.3 + b * 0.7})`;
      const sz = b > 0.93 ? 0.9 : 0.45;
      ctx.fillRect(x, y, sz, sz);
      if (b > 0.96) glowDot(ctx, x + 0.4, y + 0.4, 2.5, '#c8d8ff', 0.4);
    }
    // a big full moon (the reindeer sleigh parks in front of it)
    const MX = 198, MY = 44, MR = 11;
    ctx.fillStyle = radial(ctx, MX, MY, 34, [[0, 'rgba(255,248,210,0.38)'], [0.32, 'rgba(200,210,255,0.13)'], [1, 'rgba(160,180,255,0)']]);
    ctx.fillRect(MX - 34, MY - 34, 68, 68);
    disc(ctx, MX, MY, MR, radial(ctx, MX - 2.5, MY - 3, MR + 1, [[0, '#fffbe6'], [0.7, '#efe6bc'], [1, '#cfc595']]));
    disc(ctx, MX + 3.5, MY - 2.5, 2.4, 'rgba(160,150,110,0.42)'); disc(ctx, MX - 3.5, MY + 4, 1.6, 'rgba(160,150,110,0.38)'); disc(ctx, MX + 1, MY + 5.5, 1.1, 'rgba(160,150,110,0.3)');
    // far ridge with snowy crests
    ctx.beginPath(); ctx.moveTo(0, 175);
    for (let x = 0; x <= 256; x += 2) ctx.lineTo(x, ridgeFar(x));
    ctx.lineTo(256, 175); ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, 112, 0, 160, [[0, '#4a5d9a'], [0.12, '#2a3b78'], [0.5, '#1d2c64'], [1, '#18275a']]);
    ctx.fill();
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 2) ctx.lineTo(x, ridgeFar(x) + 0.4);
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(200,215,255,0.55)'; ctx.stroke();
    // Granåsen far away on the left: tower, in-run, landing hill
    ctx.save();
    ctx.fillStyle = '#2b3d7a';
    ctx.fillRect(34, 92, 3.5, 30); ctx.fillRect(32.5, 89, 6.5, 3.5);
    ctx.beginPath(); ctx.moveTo(37, 92); ctx.lineTo(56, 109); ctx.lineTo(56, 111); ctx.lineTo(37, 95); ctx.closePath(); ctx.fillStyle = '#c7d4ff'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(57, 109); ctx.quadraticCurveTo(70, 112, 86, 124); ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(210,225,255,0.8)'; ctx.stroke();
    glowDot(ctx, 35.7, 90, 3, '#ffd36a', 0.8); disc(ctx, 35.7, 95, 0.5, '#ff4060');
    ctx.restore();
    // the Tyholt tower: the tram's helix spirals down round its shaft
    {
      const [tx, ty] = G.TABLE.tram.helixC;
      ctx.save();
      blurShadow(ctx, 2, 1.2, 1.6, 'rgba(0,0,20,0.5)');
      ctx.fillStyle = linear(ctx, tx - 2, 0, tx + 2, 0, [[0, '#6a7aa8'], [0.5, '#3c4c84'], [1, '#22336e']]);
      ctx.fillRect(tx - 1.8, ty - 40, 3.6, 46);
      noShadow(ctx);
      ctx.beginPath(); ctx.ellipse(tx, ty - 34, 6, 2.8, 0, 0, Math.PI * 2); ctx.fillStyle = '#2c3d78'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(tx, ty - 35, 6, 2.2, 0, 0, Math.PI * 2); ctx.fillStyle = '#4a5c98'; ctx.fill();
      for (let i = 0; i < 6; i++) disc(ctx, tx - 4.4 + i * 1.75, ty - 34, 0.5, '#ffd36a');
      ctx.fillStyle = '#22336e'; ctx.fillRect(tx - 0.6, ty - 52, 1.2, 14);
      glowDot(ctx, tx, ty - 52, 3.4, '#ff4060', 0.9);
      ctx.restore();
    }
    // near ridge
    ctx.beginPath(); ctx.moveTo(0, 186);
    for (let x = 0; x <= 256; x += 2) ctx.lineTo(x, ridgeNear(x));
    ctx.lineTo(256, 186); ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, 140, 0, 186, [[0, '#16245a'], [0.62, 'rgba(26,42,98,1)'], [1, 'rgba(26,42,98,0)']]);
    ctx.fill();
    // pines along the ridge
    const r2 = rng(9);
    for (let i = 0; i < 26; i++) { const x = 12 + r2() * 232; pine(ctx, x, ridgeNear(x) + 6, 4 + r2() * 4, 0.55); }
  }

  function pine(ctx, x, y, h, a) {
    ctx.save();
    ctx.globalAlpha = a == null ? 1 : a;
    blurShadow(ctx, 1.2, 0.8, 1, 'rgba(0,0,15,0.45)');
    ctx.fillStyle = '#3a1c0c'; ctx.fillRect(x - h * 0.05, y - h * 0.12, h * 0.1, h * 0.14);
    for (let i = 0; i < 3; i++) {
      const ty = y - h + i * h * 0.28, hw = h * (0.2 + i * 0.11), bh = h * 0.42;
      ctx.beginPath(); ctx.moveTo(x, ty); ctx.lineTo(x + hw, ty + bh); ctx.quadraticCurveTo(x, ty + bh * 0.82, x - hw, ty + bh); ctx.closePath();
      ctx.fillStyle = linear(ctx, x - hw, 0, x + hw, 0, [[0, '#3a8a5c'], [0.5, '#1d5e3c'], [1, '#0e3824']]);
      ctx.fill();
      if (i === 0) noShadow(ctx);
      // snow resting on the tier
      ctx.beginPath(); ctx.moveTo(x - hw * 0.9, ty + bh * 0.96); ctx.quadraticCurveTo(x - hw * 0.2, ty + bh * 0.55, x + hw * 0.15, ty + bh * 0.7); ctx.quadraticCurveTo(x - hw * 0.2, ty + bh * 0.72, x - hw * 0.9, ty + bh * 0.96);
      ctx.fillStyle = 'rgba(238,244,255,0.9)'; ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + h * 0.06, y - h * 0.82); ctx.lineTo(x - h * 0.08, y - h * 0.82); ctx.closePath(); ctx.fillStyle = '#f2f6ff'; ctx.fill();
    ctx.restore();
  }

  // the upper playfield: Bakklandet by the river
  function paintTown(ctx) {
    // river Nidelva, frozen at the edges, with reflections
    ctx.save();
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 3) ctx.lineTo(x, riverY(x) - 13);
    for (let x = 256; x >= 0; x -= 3) ctx.lineTo(x, riverY(x) + 13);
    ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, 220, 0, 330, [[0, '#0c1640'], [0.5, '#0f1d50'], [1, '#0a1336']]);
    ctx.fill();
    ctx.clip();
    for (let i = 0; i < 90; i++) { const x = (i * 37) % 256, y = riverY(x) - 10 + ((i * 13) % 20); ctx.fillStyle = 'rgba(120,150,230,0.18)'; ctx.fillRect(x, y, 6 + (i % 4) * 2, 0.5); }
    ctx.restore();
    ctx.beginPath(); for (let x = 0; x <= 256; x += 3) ctx.lineTo(x, riverY(x) - 13); ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(225,236,255,0.7)'; ctx.stroke();
    ctx.beginPath(); for (let x = 0; x <= 256; x += 3) ctx.lineTo(x, riverY(x) + 13); ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(225,236,255,0.55)'; ctx.stroke();
    // wharf houses on the north bank (stilts in the river), lights reflected in the water
    const cols = ['#b8352f', '#e09a2e', '#e8e0cc', '#3f6fae', '#cdb444', '#a83a36', '#ece4cc', '#4e8a6a'];
    let x = 108;
    const r = rng(41);
    for (let i = 0; i < 7; i++) {
      const w = 11 + ((i * 5) % 4), h = 15 + ((i * 7) % 6);
      const base = riverY(x + w / 2) - 10;
      house(ctx, x, base, w, h, cols[i % cols.length], r);
      x += w + 1.5;
    }
    // a few small houses on the south bank
    house(ctx, 150, 372, 10, 11, '#d9d2bd', r, true);
    house(ctx, 162, 376, 11, 12, '#b8352f', r, true);
    house(ctx, 120, 392, 10, 10, '#3f6fae', r, true);
    pine(ctx, 104, 366, 9); pine(ctx, 186, 360, 8); pine(ctx, 198, 380, 7); pine(ctx, 90, 396, 8); pine(ctx, 140, 404, 6);
    // street lamps
    for (const [lx, ly] of [[138, 360], [176, 352], [100, 288]]) { ctx.fillStyle = '#0c0f1c'; ctx.fillRect(lx - 0.3, ly - 6, 0.6, 6); glowDot(ctx, lx, ly - 6.5, 6, '#ffc66a', 0.6); disc(ctx, lx, ly - 6.5, 0.8, '#fff2cc'); }
  }

  function house(ctx, x, base, w, h, col, r, dry) {
    const top = base - h;
    ctx.save();
    blurShadow(ctx, 2, 1.2, 1.6, 'rgba(0,0,20,0.5)');
    ctx.fillStyle = linear(ctx, x, 0, x + w, 0, [[0, G.shadeHex(col, 0.12)], [0.7, col], [1, G.shadeHex(col, -0.3)]]);
    ctx.fillRect(x, top + 4, w, h - 4);
    noShadow(ctx);
    // boards
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let bx = x + 1.5; bx < x + w; bx += 2.2) ctx.fillRect(bx, top + 4.5, 0.35, h - 5);
    // gable roof with snow
    ctx.beginPath(); ctx.moveTo(x - 1, top + 5); ctx.lineTo(x + w / 2, top - 1.5); ctx.lineTo(x + w + 1, top + 5); ctx.closePath();
    ctx.fillStyle = '#3a1c16'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 1.2, top + 5); ctx.lineTo(x + w / 2, top - 1.8); ctx.lineTo(x + w + 1.2, top + 5); ctx.lineTo(x + w - 0.5, top + 5.2); ctx.lineTo(x + w / 2, top + 0.8); ctx.lineTo(x + 0.5, top + 5.2); ctx.closePath();
    ctx.fillStyle = '#eef4ff'; ctx.fill();
    // windows: some warm
    for (let wy = top + 7; wy < base - 2.5; wy += 4.2) for (let wx = x + 1.6; wx < x + w - 2.4; wx += 3.2) {
      const lit = r() > 0.4;
      ctx.fillStyle = lit ? '#ffd27a' : '#1b2140';
      ctx.fillRect(wx, wy, 1.6, 2.2);
      if (lit) glowDot(ctx, wx + 0.8, wy + 1.1, 3, '#ffb84a', 0.35);
    }
    // stilts + reflection in the river
    if (!dry) {
      ctx.fillStyle = '#2a160c';
      for (let sx = x + 1; sx < x + w; sx += 3) ctx.fillRect(sx, base, 0.7, 3);
      ctx.fillStyle = linear(ctx, 0, base + 3, 0, base + 10, [[0, rgba(col, 0.25)], [1, rgba(col, 0)]]); ctx.fillRect(x, base + 3, w, 7);
    }
    ctx.restore();
  }

  // the cathedral (Nidarosdomen): the lock is at the back of its great west door
  function paintCathedral(ctx) {
    ctx.save();
    const stone = (x0, x1) => linear(ctx, x0, 0, x1, 0, [[0, '#9aa0b0'], [0.5, '#7a8092'], [1, '#555a6c']]);
    const copper = (x0, x1) => linear(ctx, x0, 0, x1, 0, [[0, '#9ae8c8'], [0.5, '#5ab496'], [1, '#2a7460']]);
    // central spire behind the front
    ctx.beginPath(); ctx.moveTo(80, 140); ctx.lineTo(83, 104); ctx.lineTo(86, 140); ctx.closePath(); ctx.fillStyle = copper(80, 86); ctx.fill();
    disc(ctx, 83, 103, 0.8, '#ffd36a');
    // the west front: a wide gothic facade with two towers
    blurShadow(ctx, 3.5, 1.6, 2.4);
    path(ctx, [[61, 140], [61, 178], [101, 186], [106, 186], [106, 140]], true);
    ctx.fillStyle = stone(61, 106); ctx.fill();
    noShadow(ctx);
    // towers
    for (const [tx, tw] of [[62, 10], [95, 10]]) {
      ctx.fillStyle = stone(tx, tx + tw); ctx.fillRect(tx, 128, tw, 50);
      ctx.beginPath(); ctx.moveTo(tx - 0.8, 129); ctx.lineTo(tx + tw / 2, 108); ctx.lineTo(tx + tw + 0.8, 129); ctx.closePath();
      ctx.fillStyle = copper(tx, tx + tw); ctx.fill();
      ctx.fillStyle = 'rgba(20,20,30,0.55)'; for (let i = 0; i < 3; i++) ctx.fillRect(tx + 1.6 + i * 2.6, 133, 1.2, 6);
    }
    // gable of the nave between the towers
    ctx.beginPath(); ctx.moveTo(71, 140); ctx.lineTo(83, 126); ctx.lineTo(95, 140); ctx.closePath(); ctx.fillStyle = stone(71, 95); ctx.fill();
    // rows of statues in pointed niches
    for (const yy of [145, 152]) for (let i = 0; i < 9; i++) {
      const x = 63.5 + i * 4.6;
      ctx.beginPath(); ctx.moveTo(x, yy + 5); ctx.lineTo(x, yy + 1.2); ctx.lineTo(x + 1.4, yy); ctx.lineTo(x + 2.8, yy + 1.2); ctx.lineTo(x + 2.8, yy + 5); ctx.closePath();
      ctx.fillStyle = 'rgba(25,26,38,0.7)'; ctx.fill();
      disc(ctx, x + 1.4, yy + 2, 0.55, 'rgba(210,214,226,0.8)');
    }
    // rose window
    const rx = 83, ry = 134;
    disc(ctx, rx, ry, 5.6, '#2a2f44');
    ctx.fillStyle = radial(ctx, rx, ry, 5, [[0, '#ffe7a0'], [0.35, '#d060e0'], [0.75, '#4a60e0'], [1, '#202a60']]);
    ctx.beginPath(); ctx.arc(rx, ry, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(30,20,40,0.8)'; ctx.lineWidth = 0.35;
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + Math.cos(a) * 5, ry + Math.sin(a) * 5); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(rx, ry, 2, 0, Math.PI * 2); ctx.stroke();
    // the great door: a pointed arch whose inside is the lock alcove
    ctx.fillStyle = 'rgba(25,26,38,0.75)';
    ctx.beginPath(); ctx.moveTo(74, 179); ctx.lineTo(74, 168); ctx.quadraticCurveTo(74, 160, 83, 158); ctx.quadraticCurveTo(92, 160, 92, 168); ctx.lineTo(92, 183); ctx.closePath(); ctx.fill();
    // the nave interior (the alcove): warm candle light on stone flags
    ctx.beginPath(); ctx.moveTo(60, 178); ctx.lineTo(101, 186); ctx.lineTo(104, 190); ctx.lineTo(98, 228); ctx.lineTo(60, 240); ctx.closePath();
    ctx.fillStyle = linear(ctx, 104, 0, 60, 0, [[0, '#3a3046'], [1, '#1c1626']]);
    ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.4;
    for (let yy = 180; yy < 242; yy += 5) { ctx.beginPath(); ctx.moveTo(58, yy); ctx.lineTo(106, yy - 3); ctx.stroke(); }
    ctx.fillStyle = radial(ctx, 76, 207, 30, [[0, 'rgba(255,196,120,0.5)'], [0.6, 'rgba(255,170,90,0.12)'], [1, 'rgba(255,190,110,0)']]); ctx.fillRect(50, 175, 60, 70);
    // candles
    for (const [cx, cy] of [[66, 194], [66, 222], [88, 196]]) { ctx.fillStyle = '#efe6cc'; ctx.fillRect(cx - 0.5, cy, 1, 2.4); glowDot(ctx, cx, cy - 0.4, 3.5, '#ffc66a', 0.8); }
    ctx.restore();
    // the lock hole
    const Lk = G.TABLE.lock;
    disc(ctx, Lk.x, Lk.y, 7.6, '#6a5640');
    disc(ctx, Lk.x, Lk.y, 6.4, radial(ctx, Lk.x - 1, Lk.y - 1.5, 7, [[0, '#000000'], [0.75, '#05030a'], [1, '#3a2a20']]));
    ctx.beginPath(); ctx.arc(Lk.x, Lk.y, 6.8, Math.PI * 1.05, Math.PI * 1.75); ctx.lineWidth = 0.6; ctx.strokeStyle = 'rgba(255,220,160,0.7)'; ctx.stroke();
    ctx.restore();
  }

  // the reindeer stable (R-E-N targets on its face): red barn with a snowy peaked roof
  function paintStable(ctx) {
    const wall = G.TABLE.walls.find((w) => w.id === 'stable');
    const P = wall.pts.slice(0, -1);
    ctx.save();
    blurShadow(ctx, 3, 1.6, 2.4);
    path(ctx, P, true); ctx.fillStyle = '#8e2a22'; ctx.fill();
    noShadow(ctx);
    path(ctx, P, true); ctx.clip();
    for (let x = 186; x < 216; x += 2.6) { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(x, 314, 0.5, 60); }
    ctx.fillStyle = linear(ctx, 190, 0, 214, 0, [[0, 'rgba(255,255,255,0.12)'], [1, 'rgba(0,0,0,0.3)']]); ctx.fillRect(186, 314, 30, 60);
    // snow roof
    ctx.beginPath(); ctx.moveTo(188, 331); ctx.lineTo(201, 316.5); ctx.lineTo(215, 328); ctx.lineTo(215, 335); ctx.quadraticCurveTo(201, 325, 189, 337); ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, 316, 0, 336, [[0, '#ffffff'], [1, '#c8d6f2']]); ctx.fill();
    // white trim, a door and a warm window
    ctx.fillStyle = '#efe6cc'; ctx.fillRect(203.5, 349, 7, 0.8); ctx.fillRect(203.5, 349, 0.8, 18); ctx.fillRect(209.7, 349, 0.8, 18);
    ctx.strokeStyle = 'rgba(239,230,204,0.8)'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(204, 350); ctx.lineTo(210, 366); ctx.moveTo(210, 350); ctx.lineTo(204, 366); ctx.stroke();
    ctx.fillStyle = '#1a0c06'; ctx.fillRect(205, 339, 5, 4); ctx.fillStyle = radial(ctx, 207.5, 341, 4, [[0, '#ffe7a0'], [1, '#e08a2a']]); ctx.fillRect(205.5, 339.5, 4, 3);
    ctx.restore();
    glowDot(ctx, 207.5, 341, 8, '#ffb84a', 0.18);
    // antlers over the door
    ctx.save(); ctx.strokeStyle = '#efe0c0'; ctx.lineWidth = 0.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(207, 347.6); ctx.lineTo(204.6, 344.6); ctx.moveTo(205.6, 345.8); ctx.lineTo(204.4, 346.2); ctx.moveTo(208, 347.6); ctx.lineTo(210.4, 344.6); ctx.moveTo(209.4, 345.8); ctx.lineTo(210.6, 346.2); ctx.stroke();
    ctx.restore();
    label(ctx, 'REN', 207.5, 330.5, 3.2, '#7a1a14', { weight: 800, retro: false });
  }

  function paintHill(ctx) {
    const T = G.TABLE;
    const rb = T.walls.find((w) => w.id === 'rampBase');
    ctx.save();
    blurShadow(ctx, 3, 1.6, 2.4);
    path(ctx, rb.pts, true);
    ctx.fillStyle = linear(ctx, 30, 410, 85, 570, [[0, '#dfe9ff'], [0.4, '#b9c9ee'], [1, '#8ea3d6']]);
    ctx.fill();
    noShadow(ctx);
    path(ctx, rb.pts, true); ctx.clip();
    ctx.fillStyle = noisePattern(ctx); ctx.fillRect(30, 400, 60, 180);
    pine(ctx, 42, 452, 9); pine(ctx, 40, 478, 8); pine(ctx, 42, 506, 9); pine(ctx, 39, 530, 7); pine(ctx, 72, 452, 6);
    ctx.restore();
  }

  function paintSkiInrun(ctx) {
    // the in-run: groomed track, red/white side boards, take-off table
    const cx = 63, ya = 448, yb = 541;
    ctx.save();
    blurShadow(ctx, 3, 1.5, 2);
    ctx.beginPath(); ctx.moveTo(cx - 9, ya); ctx.lineTo(cx + 9, ya); ctx.lineTo(cx + 15, yb); ctx.lineTo(cx - 15, yb); ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, ya, 0, yb, [[0, '#ffffff'], [1, '#dbe6ff']]);
    ctx.fill();
    noShadow(ctx);
    // tracks
    for (const o of [-3, 3]) { ctx.beginPath(); ctx.moveTo(cx + o * 0.8, ya + 2); ctx.lineTo(cx + o * 1.25, yb); ctx.lineWidth = 0.9; ctx.strokeStyle = '#8ea6dc'; ctx.stroke(); }
    // side boards
    for (const sgn of [-1, 1]) {
      const pts = [[cx + sgn * 9.5, ya], [cx + sgn * 15.5, yb]];
      stroke(ctx, pts, 2.2, '#f4f4fa', 'butt');
      ctx.setLineDash([2.5, 2.5]); stroke(ctx, pts, 2.2, '#e0283c', 'butt'); ctx.setLineDash([]);
    }
    // take-off edge + K-point blue line
    ctx.fillStyle = '#2b5ad8'; ctx.fillRect(cx - 9, ya - 0.5, 18, 1.6);
    ctx.fillStyle = '#1a2a6a'; ctx.fillRect(cx - 12, 500, 24, 0.7);
    label(ctx, 'HS140', cx, 522, 5.5, '#28408c', { weight: 800 });
    label(ctx, 'GRANÅSEN', cx, 512, 3.2, '#5a72b8', { maxW: 22 });
    ctx.restore();
  }

  function paintBellStand(ctx) {
    // a little wooden bell stand with a snowy peaked roof (the bells are the targets under it)
    ctx.save();
    blurShadow(ctx, 2.5, 1.4, 2);
    path(ctx, [[101, 457], [101, 450], [121, 441], [142, 450], [142, 457]], true);
    ctx.fillStyle = '#5a3018'; ctx.fill();
    noShadow(ctx);
    path(ctx, [[100, 451], [121, 440.5], [143, 451], [141, 452.5], [121, 443.5], [102, 452.5]], true);
    ctx.fillStyle = '#f2f6ff'; ctx.fill();
    ctx.fillStyle = '#3a1c0c'; ctx.fillRect(102, 453, 39, 3.4);
    ctx.fillStyle = 'rgba(255,220,150,0.4)'; ctx.fillRect(103, 453.6, 37, 0.6);
    ctx.restore();
  }

  function paintCabin(ctx) {
    const T = G.TABLE;
    const wall = T.walls.find((w) => w.id === 'cabin');
    ctx.save();
    blurShadow(ctx, 3, 1.6, 2.4);
    path(ctx, wall.pts.concat([[240, 561], [240, 431]]), true);
    ctx.fillStyle = '#6a3a18'; ctx.fill();
    noShadow(ctx);
    path(ctx, wall.pts.concat([[240, 561], [240, 431]]), true); ctx.clip();
    // logs
    for (let y = 446; y < 562; y += 4.2) {
      ctx.fillStyle = linear(ctx, 0, y, 0, y + 4.2, [[0, '#8e5426'], [0.5, '#6a3a18'], [1, '#3a1c0c']]);
      ctx.fillRect(180, y, 60, 4.2);
    }
    // red roof with snow (top part)
    ctx.beginPath(); ctx.moveTo(180, 430); ctx.lineTo(240, 410); ctx.lineTo(240, 452); ctx.lineTo(180, 470); ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, 420, 0, 470, [[0, '#c02838'], [1, '#7a1220']]); ctx.fill();
    ctx.strokeStyle = 'rgba(60,8,14,0.5)'; ctx.lineWidth = 0.5;
    for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(180, 440 + k * 4); ctx.lineTo(240, 420 + k * 4); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(180, 430); ctx.lineTo(240, 410); ctx.lineTo(240, 437); ctx.quadraticCurveTo(212, 444, 180, 449); ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, 420, 0, 448, [[0, '#ffffff'], [1, '#c8d6f2']]); ctx.fill();
    // icicles under the snow
    ctx.fillStyle = 'rgba(220,236,255,0.9)';
    for (let k = 0; k < 9; k++) { const ix = 186 + k * 5.6, iy = 448 - (ix - 180) * 0.2; ctx.beginPath(); ctx.moveTo(ix - 0.8, iy); ctx.lineTo(ix + 0.8, iy); ctx.lineTo(ix, iy + 2.5 + (k % 3)); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    // warm window, door, wreath
    ctx.fillStyle = '#1a0c06'; ctx.fillRect(214, 486, 10, 9);
    ctx.fillStyle = radial(ctx, 219, 490, 7, [[0, '#ffe7a0'], [1, '#e08a2a']]); ctx.fillRect(215, 487, 8, 7);
    ctx.fillStyle = '#3a1c0c'; ctx.fillRect(218.6, 487, 0.8, 7); ctx.fillRect(215, 490, 8, 0.8);
    glowDot(ctx, 219, 491, 14, '#ffb84a', 0.25);
    ctx.fillStyle = '#2a1408'; ctx.fillRect(222, 502, 7, 12); ctx.fillStyle = '#5a3018'; ctx.fillRect(223, 503, 5, 11);
    ctx.beginPath(); ctx.arc(225.5, 499, 2.6, 0, Math.PI * 2); ctx.lineWidth = 1.3; ctx.strokeStyle = '#2a8a4a'; ctx.stroke(); disc(ctx, 225.5, 501.4, 0.7, '#e0283c');
    label(ctx, 'JULELANDSBY', 216, 522, 2.7, 'rgba(255,230,180,0.85)', { retro: false });
    // the chimney: bricks around the scoop
    const Sc = T.saucer;
    ctx.save();
    blurShadow(ctx, 2, 1, 1.4);
    disc(ctx, Sc.x, Sc.y, 9.5, '#7a2c1e');
    noShadow(ctx);
    for (let a = 0; a < 16; a++) {
      const a0 = (a / 16) * Math.PI * 2, a1 = ((a + 0.9) / 16) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(Sc.x, Sc.y, 9.3, a0, a1); ctx.arc(Sc.x, Sc.y, 6.4, a1, a0, true); ctx.closePath();
      ctx.fillStyle = a % 2 ? '#a5432c' : '#8a3424'; ctx.fill();
    }
    disc(ctx, Sc.x, Sc.y, 6.2, radial(ctx, Sc.x - 1, Sc.y - 1.2, 7, [[0, '#000000'], [0.8, '#07030a'], [1, '#2a1008']]));
    ctx.beginPath(); ctx.arc(Sc.x, Sc.y, 9.4, Math.PI * 1.1, Math.PI * 1.6); ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(245,250,255,0.9)'; ctx.stroke();
    ctx.restore();
  }

  function paintTree(ctx) {
    const top = 566, base = 690, cx = 120;
    ctx.save();
    // warm glow behind and a snowy mound at the foot
    ctx.fillStyle = radial(ctx, cx, 630, 72, [[0, 'rgba(255,200,120,0.18)'], [1, 'rgba(255,200,120,0)']]); ctx.fillRect(cx - 72, 558, 144, 144);
    ctx.save(); ctx.translate(cx, base); ctx.scale(1, 0.28);
    ctx.fillStyle = radial(ctx, 0, 0, 44, [[0, 'rgba(240,246,255,0.55)'], [1, 'rgba(240,246,255,0)']]); ctx.fillRect(-44, -44, 88, 88);
    ctx.restore();
    ctx.fillStyle = '#3a1c0c'; ctx.fillRect(cx - 3.5, base - 8, 7, 10);
    const tiers = 5, r = rng(29);
    for (let i = 0; i < tiers; i++) {
      const ty = top + 2 + i * 21, hw = 13 + i * 7.6, th = 31;
      // a tier with drooping branch tips along its lower edge
      const n = 4 + i;
      ctx.beginPath();
      ctx.moveTo(cx, ty - (i ? 2 : 8));
      ctx.quadraticCurveTo(cx + hw * 0.45, ty + th * 0.45, cx + hw, ty + th);
      for (let k = n; k > 0; k--) {
        const x0 = cx - hw + (k / n) * hw * 2, x1 = cx - hw + ((k - 1) / n) * hw * 2;
        const sag = 4 + r() * 2;
        ctx.quadraticCurveTo((x0 + x1) / 2, ty + th - sag, x1, ty + th + (k === 1 ? 0 : r() * 1.5));
      }
      ctx.quadraticCurveTo(cx - hw * 0.45, ty + th * 0.45, cx, ty - (i ? 2 : 8));
      ctx.closePath();
      blurShadow(ctx, 3.5, 1.8, 2.6);
      ctx.fillStyle = linear(ctx, cx - hw, 0, cx + hw, 0, [[0, '#46b072'], [0.42, '#21703f'], [0.75, '#155230'], [1, '#0a3220']]);
      ctx.fill();
      noShadow(ctx);
      // needles: short darker strokes
      ctx.save(); ctx.clip();
      ctx.strokeStyle = 'rgba(4,30,16,0.35)'; ctx.lineWidth = 0.5;
      for (let k = 0; k < 18 + i * 6; k++) { const px = cx - hw + r() * hw * 2, py = ty + 4 + r() * (th - 6); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + (px < cx ? -2.2 : 2.2), py + 2.4); ctx.stroke(); }
      ctx.fillStyle = linear(ctx, 0, ty, 0, ty + th, [[0, 'rgba(0,0,0,0.25)'], [0.3, 'rgba(0,0,0,0)']]); ctx.fillRect(cx - hw, ty, hw * 2, th);
      ctx.restore();
      // snow along the branch tips
      ctx.beginPath(); ctx.moveTo(cx - hw * 0.95, ty + th - 1.5); ctx.quadraticCurveTo(cx - hw * 0.3, ty + th - 7, cx + hw * 0.3, ty + th - 4.5);
      ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(236,244,255,0.85)'; ctx.lineCap = 'round'; ctx.stroke();
    }
    // garlands of lights
    const r2 = rng(17);
    for (let i = 0; i < 4; i++) {
      const y0 = top + 22 + i * 21, hw = 15 + i * 7.6;
      ctx.beginPath();
      for (let k = 0; k <= 20; k++) { const u = k / 20, x = cx - hw + u * hw * 2, y = y0 + u * 9 + Math.sin(u * Math.PI) * 3; if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.lineWidth = 0.5; ctx.strokeStyle = 'rgba(255,215,120,0.55)'; ctx.stroke();
      for (let k = 0; k <= 8; k++) {
        const u = k / 8, x = cx - hw + u * hw * 2, y = y0 + u * 9 + Math.sin(u * Math.PI) * 3;
        const c = ['#ff5060', '#ffd040', '#60a0ff', '#70ff90'][Math.floor(r2() * 4)];
        glowDot(ctx, x, y, 2.6, c, 0.6); disc(ctx, x, y, 0.55, '#fffbe8');
      }
    }
    ctx.restore();
  }

  function paintPoster(ctx) {
    // MØRKETID IMPERIAL STOUT on a brick wall
    const x = 162, y = 576, w = 60, h = 32;
    ctx.save();
    blurShadow(ctx, 3, 1.4, 2);
    ctx.fillStyle = '#4a1c16'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    noShadow(ctx);
    for (let j = 0; j < (h + 6) / 2.4; j++) for (let i = 0; i < (w + 6) / 5; i++) {
      ctx.fillStyle = (i + j) % 3 ? '#5c241c' : '#3c140e';
      ctx.fillRect(x - 3 + i * 5 + (j % 2) * 2.5, y - 3 + j * 2.4, 4.6, 2.1);
    }
    ctx.fillStyle = linear(ctx, 0, y, 0, y + h, [[0, '#d9a54a'], [1, '#8a5a1c']]); ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = linear(ctx, 0, y, 0, y + h, [[0, '#1c120c'], [1, '#0a0604']]); ctx.fillRect(x, y, w, h);
    label(ctx, 'MØRKETID', x + 3, y + 7, 7.4, '#f0c050', { align: 'left', weight: 800 });
    label(ctx, 'IMPERIAL STOUT', x + 3, y + 14.5, 4.2, '#efe2c0', { align: 'left', retroText: 'STOUT' });
    label(ctx, '11%', x + 3, y + 21, 3.6, '#c89a40', { align: 'left' });
    label(ctx, 'JUL', x + 3, y + 26.5, 3.6, '#ff5064', { align: 'left' });
    // a glass of stout
    ctx.fillStyle = '#1a0a04'; ctx.fillRect(x + 47, y + 14, 8, 15);
    ctx.fillStyle = '#efe2c0'; ctx.fillRect(x + 47, y + 13, 8, 2.6);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x + 48, y + 16, 1, 12);
    glowDot(ctx, x + w / 2, y + h / 2, 34, '#ffb84a', 0.08);
    ctx.restore();
  }

  function paintFootballer(ctx) {
    // a tiny footballer in a red shirt shooting at a snowy goal
    const x = 186, y = 676;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,20,0.3)'; ctx.beginPath(); ctx.ellipse(x + 2.4, y + 8.6, 3, 0.9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a3010'; ctx.fillRect(x + 1, y, 2.4, 1);
    ctx.fillStyle = '#f0c090'; ctx.fillRect(x + 1, y + 1, 2.4, 1.6);
    ctx.fillStyle = '#e0283c'; ctx.fillRect(x, y + 2.6, 4.4, 3);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 0.6, y + 5.6, 3.4, 1.2);
    ctx.fillStyle = '#e0283c'; ctx.fillRect(x + 0.8, y + 6.8, 1, 1.6); ctx.fillRect(x + 3.4, y + 6.4, 1.6, 1);
    disc(ctx, x + 7.5, y + 7.6, 0.9, '#ffffff');
    ctx.strokeStyle = '#f2f6ff'; ctx.lineWidth = 0.7;
    ctx.strokeRect(206, 668, 12, 9);
    ctx.strokeStyle = 'rgba(200,215,255,0.5)'; ctx.lineWidth = 0.25;
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(206 + i * 2, 668); ctx.lineTo(206 + i * 2, 677); ctx.stroke(); }
    for (let j = 1; j < 4; j++) { ctx.beginPath(); ctx.moveTo(206, 668 + j * 2.2); ctx.lineTo(218, 668 + j * 2.2); ctx.stroke(); }
    ctx.restore();
  }

  function paintLaneFloor(ctx, vis) {
    if (!vis(170, 880)) return;
    ctx.fillStyle = linear(ctx, 232, 0, 248, 0, [[0, '#070a1c'], [0.5, '#121a3e'], [1, '#070a1c']]);
    ctx.fillRect(232, 172, 16, 700);
    for (let y = 200; y < 860; y += 18) {
      if (!vis(y, y + 6)) continue;
      ctx.beginPath(); ctx.moveTo(236, y + 5); ctx.lineTo(240, y); ctx.lineTo(244, y + 5);
      ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgba(90,120,210,0.35)'; ctx.stroke();
    }
  }

  function paintLabels(ctx, vis) {
    if (vis(60, 80)) for (const [ch, x] of [['J', 96], ['U', 120], ['L', 144]]) label(ctx, ch, x, 70.5, 5.5, '#ffe7a8', { weight: 800, outline: 1 });
    if (vis(160, 180)) { label(ctx, 'NIDAROSDOMEN', 83, 174.5, 3, '#eef0fa', { spacing: 0.25, outline: 0.8, retro: false }); }
    if (vis(440, 470)) label(ctx, 'BYBRUA', 170, 465, 3.6, '#ffd0d6', { outline: 1 });
    if (vis(525, 545)) label(ctx, 'TRAM', 91, 538.5, 3.4, '#ffd8a8', { outline: 1, weight: 800 });
  }

  function paintWalls(ctx, vis) {
    const T = G.TABLE;
    for (const w of T.walls) {
      if (w.id === 'outer' || w.style === 'slingbody') continue;
      let y0 = Infinity, y1 = -Infinity;
      for (const p of w.pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      if (!vis(y0 - 4, y1 + 4)) continue;
      if (w.style === 'guide' || w.style === 'snow') {
        blurShadow(ctx, 2, 1.2, 1.8);
        chrome(ctx, w.pts, 2.4);
        noShadow(ctx);
      } else if (w.style === 'lane') {
        blurShadow(ctx, 2, 1.2, 1.8);
        stroke(ctx, w.pts, 4, '#0b0d16');
        stroke(ctx, w.pts, 3, linear(ctx, w.pts[0][0] - 2, 0, w.pts[0][0] + 2, 0, [[0, '#ffffff'], [1, '#aeb6d0']]));
        noShadow(ctx);
        disc(ctx, w.pts[0][0], w.pts[0][1] + 0.5, 2.3, radial(ctx, w.pts[0][0] - 0.6, w.pts[0][1], 2.6, [[0, '#ff8090'], [1, '#a01428']]));
      } else if (w.style === 'dome') {
        blurShadow(ctx, 2.5, 1.3, 2);
        stroke(ctx, w.pts, 3.6, '#2a2c38');
        noShadow(ctx);
        stroke(ctx, w.pts, 2.6, linear(ctx, 60, 0, 104, 0, [[0, '#a7acba'], [1, '#6d7384']]));
        ctx.save(); ctx.translate(-0.3, -0.4); stroke(ctx, w.pts, 0.7, 'rgba(255,255,255,0.55)'); ctx.restore();
      } else if (w.style === 'block' || w.style === 'rampbase' || w.style === 'cabin' || w.style === 'stable') {
        stroke(ctx, w.pts, 3, 'rgba(8,10,20,0.85)');
        stroke(ctx, w.pts, 1.6, w.style === 'cabin' ? '#3a1c0c' : w.style === 'rampbase' ? '#eef4ff' : w.style === 'stable' ? '#efe6cc' : '#5a3018');
      }
    }
    // the snowball channel back plate
    const K = T.captive;
    if (vis(K.m[1] - 40, K.m[1] + 10)) {
      const ex = K.m[0] + K.u[0] * (K.L + 5.5), ey = K.m[1] + K.u[1] * (K.L + 5.5);
      disc(ctx, ex, ey, 3.2, '#16203a');
      glowDot(ctx, ex, ey, 5, '#3ee0ff', 0.35);
    }
  }

  function paintSlings(ctx, vis) {
    const T = G.TABLE;
    if (!vis(715, 795)) return;
    for (const s of T.slings) {
      const tri = s.side < 0 ? [[42, 722], [42, 772], [66, 790]] : [[198, 722], [198, 772], [174, 790]];
      ctx.save();
      blurShadow(ctx, 3, 1.6, 2.4);
      path(ctx, tri, true);
      ctx.fillStyle = '#d8dce8'; ctx.fill();
      noShadow(ctx);
      path(ctx, tri, true); ctx.clip();
      // candy-cane plastic
      ctx.translate(tri[0][0], tri[0][1]);
      ctx.rotate(s.side < 0 ? -0.7 : 0.7);
      for (let i = -12; i < 12; i++) { ctx.fillStyle = i % 2 ? 'rgba(230,30,55,0.92)' : 'rgba(250,248,252,0.95)'; ctx.fillRect(i * 3.4, -40, 3.4, 120); }
      ctx.restore();
      ctx.save(); path(ctx, tri, true); ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.stroke(); ctx.restore();
      // gloss
      ctx.save(); path(ctx, tri, true); ctx.clip(); ctx.fillStyle = linear(ctx, tri[0][0], tri[0][1], tri[2][0], tri[2][1], [[0, 'rgba(255,255,255,0.35)'], [0.5, 'rgba(255,255,255,0)']]); ctx.fill(); ctx.restore();
      // rubber band along the kicking face
      stroke(ctx, [s.a, s.b], 2.2, '#0b0d16');
      stroke(ctx, [s.a, s.b], 1.5, '#f4f4f8');
    }
  }

  function paintPosts(ctx, vis) {
    for (const p of G.TABLE.posts) {
      if (!vis(p.y - 6, p.y + 6)) continue;
      blurShadow(ctx, 1.8, 1, 1.5);
      disc(ctx, p.x, p.y, p.r + 0.6, '#0b0d16');
      noShadow(ctx);
      disc(ctx, p.x, p.y, p.r + 0.2, radial(ctx, p.x - p.r * 0.4, p.y - p.r * 0.5, p.r * 1.6, [[0, '#ffffff'], [0.6, '#e4e6ee'], [1, '#9aa0b6']]));
      disc(ctx, p.x, p.y, Math.max(0.8, p.r - 1.4), radial(ctx, p.x - 0.4, p.y - 0.5, p.r, [[0, '#f8f0c0'], [1, '#8a6a20']]));
    }
  }

  // =====================================================================
  //   OVER-THE-BALL PIECES: bridge ramp, wireforms, apron
  // =====================================================================
  function railOffsets(pts, off) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      out.push([pts[i][0] - (dy / L) * off, pts[i][1] + (dx / L) * off]);
    }
    return out;
  }
  function bbox(pts, pad) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    return [x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2];
  }
  function wireform(ctx, pts, gap, w) {
    const L = railOffsets(pts, -gap), R = railOffsets(pts, gap);
    // ties
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (acc > 10) { acc = 0; stroke(ctx, [L[i], R[i]], 0.8, '#5a6278'); }
    }
    chrome(ctx, L, w); chrome(ctx, R, w);
  }
  // split a long diagonal piece into horizontal bands with tight x-ranges (far less transparent overdraw per frame)
  function chunked(pts, pad, s, draw, extra, bandU) {
    const [, by0, , h] = bbox(pts.concat(extra || []), pad);
    const out = [], band = Math.round((bandU || 48) * s) / s, y0 = Math.floor(by0 * s) / s;
    for (let y = y0; y < by0 + h; y = Math.round((y + band) * s) / s) {
      const inBand = pts.concat(extra || []).filter((p) => p[1] >= y - pad && p[1] <= y + band + pad);
      // include the segments crossing the band
      for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; if ((a[1] - y) * (b[1] - y) < 0 || (a[1] - y - band) * (b[1] - y - band) < 0) inBand.push(a, b); }
      if (!inBand.length) continue;
      let x0 = Infinity, x1 = -Infinity;
      for (const p of inBand) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
      x0 = Math.floor((x0 - pad) * s) / s; x1 += pad;
      out.push(sprite(x0, y, x1 - x0, band, s, (ctx) => { ctx.beginPath(); ctx.rect(x0, y, x1 - x0, band); ctx.clip(); draw(ctx); }, true));
    }
    return out;
  }
  // ---------- depth: rails are drawn lifted by their height, their shadows dropped (see TABLE.proj) ----------
  function resample(pts, step) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
      for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
    }
    return out;
  }
  function cumLen(pts) { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; }
  function zProfile(pts, zf) { const c = cumLen(pts), len = c[c.length - 1]; return c.map((v) => zf(v, len)); }
  function lift(pts, zs, extra) { const P = G.TABLE.proj; return pts.map((p, i) => [p[0], p[1] - P.dy * (zs[i] + (extra || 0))]); }
  function drop(pts, zs) { const P = G.TABLE.proj; return pts.map((p, i) => [p[0] + P.shx + P.shzx * zs[i], p[1] + P.shy + P.shzy * zs[i]]); }

  function makeWire(pts0, zf, s, gap, w) {
    const D = resample(pts0, 3), zs = zProfile(D, zf), pts = lift(D, zs), sh = drop(D, zs);
    return chunked(pts, gap + 5, s, (ctx) => {
      // shadow on the playfield below the wire
      stroke(ctx, railOffsets(sh, -gap), w * 1.2, 'rgba(0,0,12,0.26)'); stroke(ctx, railOffsets(sh, gap), w * 1.2, 'rgba(0,0,12,0.26)');
      wireform(ctx, pts, gap, w);
    }, sh);
  }
  function makeBridge(s) {
    const T = G.TABLE, Z = T.rz;
    // the deck ends where the ball drops into the upper-left lane
    const inc = resample(T.bridge.incline, 3), zi = zProfile(inc, Z.bridgeIncline);
    const run = resample(T.bridge.path, 3), zr = zProfile(run, Z.bridgeRun);
    let cut = run.length - 1;
    for (let i = 0; i < run.length; i++) if (run[i][1] < run[cut][1]) cut = i;
    const D = inc.concat(run.slice(1, cut + 1)), zs = zi.concat(zr.slice(1, cut + 1));
    const pts = lift(D, zs), sh = drop(D, zs);
    const portal = [[T.bridge.entry.a[0] - 6, 432], [T.bridge.entry.b[0] + 6, 432]];
    return chunked(pts, 12, s, (ctx) => {
      const half = 6.6;
      const L = railOffsets(pts, -half), R = railOffsets(pts, half);
      const deck = L.concat(R.slice().reverse());
      // shadow (the deck seen from above, dropped by its height)
      const sL = railOffsets(sh, -half), sR = railOffsets(sh, half);
      path(ctx, sL.concat(sR.slice().reverse()), true); ctx.fillStyle = 'rgba(0,0,14,0.3)'; ctx.fill();
      // translucent wooden deck
      path(ctx, deck, true);
      ctx.fillStyle = 'rgba(122,66,36,0.7)';
      ctx.fill();
      ctx.save(); path(ctx, deck, true); ctx.clip();
      // planks across the deck
      let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (acc > 2.2) { acc = 0; stroke(ctx, [L[i], R[i]], 0.45, 'rgba(40,18,8,0.55)', 'butt'); }
      }
      ctx.fillStyle = 'rgba(255,240,220,0.06)'; ctx.fill();
      ctx.restore();
      // red railings with white posts
      for (const side of [L, R]) {
        stroke(ctx, side, 2.4, '#1a0608');
        stroke(ctx, side, 1.7, '#c4202e');
        ctx.save(); ctx.translate(-0.25, -0.35); stroke(ctx, side, 0.5, 'rgba(255,190,190,0.8)'); ctx.restore();
        for (let i = 4; i < side.length - 2; i += 6) disc(ctx, side[i][0], side[i][1], 0.9, '#f4eee8');
      }
      // Lykkens portal at the mouth: two red posts and a crossbeam
      const m0 = [T.bridge.entry.a[0] - 1, 452], m1 = [T.bridge.entry.b[0] + 1, 452];
      ctx.save();
      blurShadow(ctx, 2, 1.5, 2);
      ctx.fillStyle = '#b01828';
      ctx.fillRect(m0[0] - 1.6, m0[1] - 10, 3.2, 12); ctx.fillRect(m1[0] - 1.6, m1[1] - 10, 3.2, 12);
      ctx.beginPath(); ctx.moveTo(m0[0] - 3, m0[1] - 10); ctx.quadraticCurveTo((m0[0] + m1[0]) / 2, m0[1] - 17, m1[0] + 3, m1[1] - 10); ctx.lineTo(m1[0] + 3, m1[1] - 7); ctx.quadraticCurveTo((m0[0] + m1[0]) / 2, m0[1] - 14, m0[0] - 3, m0[1] - 7); ctx.closePath();
      ctx.fill();
      noShadow(ctx);
      label(ctx, 'LYKKENS PORTAL', (m0[0] + m1[0]) / 2, m0[1] - 11.6, 2.6, '#ffe7a8', { retro: false });
      ctx.restore();
    }, portal.concat(sh));
  }

  // ---------- GRÅKALLBANEN: a tram line on a viaduct, with catenary, a station and a helix round the tower ----------
  function tramTrack(ctx, pts, zs, from, to, opts) {
    const o = opts || {};
    const seg = pts.slice(from, to + 1);
    if (seg.length < 2) return;
    const L = railOffsets(seg, -4.4), R = railOffsets(seg, 4.4);
    // a see-through deck between the side beams, then the sleepers
    const dL = railOffsets(seg, -5.2), dR = railOffsets(seg, 5.2);
    path(ctx, dL.concat(dR.slice().reverse()), true); ctx.fillStyle = 'rgba(16,14,30,0.5)'; ctx.fill();
    for (let i = 0; i < seg.length; i += 1) {
      if ((from + i) % 2) continue;
      stroke(ctx, [L[i], R[i]], 1.15, o.sleeper || 'rgba(140,92,54,0.95)', 'butt');
    }
    // two rails
    for (const off of [-3.1, 3.1]) {
      const r = railOffsets(seg, off);
      stroke(ctx, r, 1.5, '#0b0d16');
      stroke(ctx, r, 0.95, '#8a93ac');
      ctx.save(); ctx.translate(-0.15, -0.25); stroke(ctx, r, 0.4, '#f2f5ff'); ctx.restore();
    }
    // side beams of the viaduct: dark steel with a warm lit edge
    for (const off of [-5.4, 5.4]) { const r = railOffsets(seg, off); stroke(ctx, r, 1.2, '#14121e'); ctx.save(); ctx.translate(-0.15, -0.3); stroke(ctx, r, 0.45, o.trim || '#d8904a'); ctx.restore(); }
  }
  function makeTram(s) {
    const T = G.TABLE, Tm = T.tram, Z = T.rz;
    const inc = resample(Tm.incline, 2.5), zi = zProfile(inc, Z.tramIncline);
    const stS = cumLen(Tm.path)[Tm.stationI];
    const D = resample(Tm.path, 2.5), zp = zProfile(D, (v, len) => Z.tramPath(v, len, stS));
    const cD = cumLen(D);
    let sti = 0; while (sti < D.length - 1 && cD[sti] < stS) sti++;
    const all = inc.concat(D.slice(1)), zs = zi.concat(zp.slice(1));
    const P = lift(all, zs), Sh = drop(all, zs);
    const nInc = inc.length - 1, st = nInc + sti;           // index of the station in `all`
    // viaduct pillars along the run
    const pillars = [];
    const cAll = cumLen(all);
    let next = 26;
    for (let i = 0; i < st; i++) if (cAll[i] >= next) { pillars.push(i); next += 34; }
    const catenary = pillars.filter((_, k) => k % 2 === 0);
    const extra = Sh.concat(pillars.map((i) => all[i]));
    // the station platform beside the helix entrance
    const sp = P[st];
    const gate = { x0: 80.5, x1: 101.5, y: 470 };
    extra.push([gate.x0 - 3, gate.y - 18], [gate.x1 + 3, gate.y + 2], [sp[0] - 16, sp[1] - 12], [sp[0] + 4, sp[1] + 8]);
    return chunked(P, 10, s, (ctx) => {
      // shadows: track, pillars
      for (const off of [-3.6, 3.6]) stroke(ctx, railOffsets(Sh, off), 1.6, 'rgba(0,0,14,0.24)');
      for (const i of pillars) { const g = [all[i][0] + 1.2, all[i][1] + 2]; stroke(ctx, [g, Sh[i]], 1.8, 'rgba(0,0,14,0.22)'); }
      // pillars from the ground up to the deck
      for (const i of pillars) {
        const g = all[i], t = P[i];
        stroke(ctx, [[g[0], g[1] + 0.5], [t[0], t[1] + 1]], 2.2, '#0b0d16', 'butt');
        stroke(ctx, [[g[0] - 0.3, g[1] + 0.5], [t[0] - 0.3, t[1] + 1]], 1.1, '#6a6070', 'butt');
        disc(ctx, g[0], g[1] + 0.6, 1.4, 'rgba(10,10,20,0.6)');
      }
      // lane-mouth gantry with the line's name
      const gz = 18, top = gate.y - gz * T.proj.dy;
      for (const x of [gate.x0, gate.x1]) { stroke(ctx, [[x, gate.y], [x, top]], 1.6, '#0b0d16', 'butt'); stroke(ctx, [[x - 0.2, gate.y], [x - 0.2, top]], 0.8, '#c8a050', 'butt'); }
      // the climb and the run
      tramTrack(ctx, P, zs, 0, st);
      // catenary poles beside the track, each with an arm and a little insulator over the rails
      for (const i of catenary) {
        const r = railOffsets(P.slice(Math.max(0, i - 1), i + 2), 7.5)[Math.min(1, i)], up = 9;
        stroke(ctx, [r, [r[0], r[1] - up]], 1.3, '#0b0d16', 'butt'); stroke(ctx, [[r[0] - 0.2, r[1]], [r[0] - 0.2, r[1] - up]], 0.6, '#9aa0b0', 'butt');
        stroke(ctx, [[r[0], r[1] - up + 1], [P[i][0], P[i][1] - up + 3]], 0.6, '#2a2e3c');
        disc(ctx, P[i][0], P[i][1] - up + 3, 0.6, '#c8a050');
      }
      // sign board on the gantry
      ctx.save();
      blurShadow(ctx, 1.5, 1, 1.5);
      ctx.fillStyle = '#1c3a7a'; UIrr(ctx, gate.x0 - 2.5, top - 5.6, gate.x1 - gate.x0 + 5, 6.2, 1); ctx.fill();
      noShadow(ctx);
      ctx.strokeStyle = '#f0d890'; ctx.lineWidth = 0.4; UIrr(ctx, gate.x0 - 2.1, top - 5.2, gate.x1 - gate.x0 + 4.2, 5.4, 0.8); ctx.stroke();
      label(ctx, 'GRÅKALLBANEN', (gate.x0 + gate.x1) / 2, top - 2.4, 2.5, '#ffe7a8', { retro: false, weight: 800 });
      ctx.restore();
      // the helix, drawn from the bottom ring up so the higher ring passes over the lower one
      const n = all.length - 1;
      for (let a = n; a > st; a -= 6) tramTrack(ctx, P, zs, Math.max(st, a - 7), a, { noBeams: true });
      // station platform with a shelter and a lantern
      const px = sp[0] - 12, py = sp[1] - 4;
      ctx.save();
      blurShadow(ctx, 2, 1.4, 2);
      ctx.fillStyle = '#5a4a40'; ctx.fillRect(px, py, 7, 10);
      noShadow(ctx);
      ctx.fillStyle = '#8a7a6c'; ctx.fillRect(px, py, 7, 1);
      ctx.fillStyle = '#b8352f'; ctx.fillRect(px + 0.5, py - 5, 6, 4.2);
      ctx.fillStyle = '#eef4ff'; ctx.beginPath(); ctx.moveTo(px - 0.8, py - 4.6); ctx.lineTo(px + 3.5, py - 7.6); ctx.lineTo(px + 7.8, py - 4.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd27a'; ctx.fillRect(px + 2, py - 3.6, 3, 2);
      ctx.restore();
      glowDot(ctx, px + 3.5, py - 2.6, 6, '#ffb84a', 0.35);
    }, extra);
  }
  function UIrr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }

  // ---------- the reindeer sleigh (side view, facing left; the ball rides at 0,0) ----------
  function reindeer(ctx, x, y, frame, lead, dark) {
    const body = dark ? '#5a3418' : '#7a4a24', belly = dark ? '#3a200c' : '#c8a070';
    // legs (galloping: stretched or tucked)
    ctx.strokeStyle = dark ? '#2a1606' : '#4a2a10'; ctx.lineWidth = 0.6; ctx.lineCap = 'round';
    ctx.beginPath();
    if (frame) { ctx.moveTo(x - 1.8, y + 1); ctx.lineTo(x - 3.6, y + 3); ctx.moveTo(x - 1.2, y + 1); ctx.lineTo(x - 2.6, y + 3.3); ctx.moveTo(x + 1.8, y + 1); ctx.lineTo(x + 3.8, y + 2.6); ctx.moveTo(x + 1.2, y + 1); ctx.lineTo(x + 3, y + 3); }
    else { ctx.moveTo(x - 1.6, y + 1); ctx.lineTo(x - 1, y + 3.2); ctx.moveTo(x - 1, y + 1); ctx.lineTo(x + 0.2, y + 2.8); ctx.moveTo(x + 1.6, y + 1); ctx.lineTo(x + 1, y + 3.2); ctx.moveTo(x + 1, y + 1); ctx.lineTo(x + 2.2, y + 2.8); }
    ctx.stroke();
    // body, neck, head
    ctx.beginPath(); ctx.ellipse(x, y, 2.8, 1.35, 0, 0, Math.PI * 2); ctx.fillStyle = body; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 0.3, y + 0.6, 2.2, 0.6, 0, 0, Math.PI * 2); ctx.fillStyle = belly; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 2, y - 0.6); ctx.lineTo(x - 3.4, y - 2.6); ctx.lineTo(x - 2.4, y - 2.9); ctx.lineTo(x - 1.2, y - 0.2); ctx.closePath(); ctx.fillStyle = body; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x - 3.7, y - 2.9, 1.2, 0.75, -0.3, 0, Math.PI * 2); ctx.fill();
    disc(ctx, x + 2.7, y - 0.4, 0.55, '#efe0c0'); // tail
    // antlers
    ctx.strokeStyle = '#efe0c0'; ctx.lineWidth = 0.35;
    ctx.beginPath(); ctx.moveTo(x - 3.3, y - 3.4); ctx.lineTo(x - 2.6, y - 5.2); ctx.lineTo(x - 1.8, y - 5.6); ctx.moveTo(x - 2.85, y - 4.6); ctx.lineTo(x - 3.6, y - 5.4); ctx.moveTo(x - 3.7, y - 3.5); ctx.lineTo(x - 4.2, y - 5); ctx.stroke();
    disc(ctx, x - 4.8, y - 2.7, 0.35, '#1a0c06');
    if (lead) { glowDot(ctx, x - 2.6, y - 1.2, 1.8, '#ffd060', 0.6); disc(ctx, x - 2.6, y - 1.2, 0.55, '#ffd040'); } // bell on the collar
  }
  function makeSleighTeam(s, frame) {
    return sprite(-36, -12, 48, 20, s, (ctx) => {
      // reins
      ctx.strokeStyle = 'rgba(255,215,110,0.85)'; ctx.lineWidth = 0.35;
      ctx.beginPath(); ctx.moveTo(-5.6, -1.4); ctx.quadraticCurveTo(-14, 0.5, -26.5, -2.2); ctx.moveTo(-5.6, -1.4); ctx.quadraticCurveTo(-12, -0.8, -16.5, -2.4); ctx.stroke();
      // two pairs and a lead reindeer with a bell in front (the far animal of a pair a little darker and higher)
      const f2 = frame ? 0 : 1;
      reindeer(ctx, -16.5, -2.6, f2, false, true); reindeer(ctx, -24.5, -2.6, frame, false, true);
      reindeer(ctx, -15, -0.9, frame, false, false); reindeer(ctx, -23, -0.9, f2, false, false);
      reindeer(ctx, -31, -1.8, frame, true, false);
      // the sleigh: runners, back with Santa
      ctx.strokeStyle = '#ffd040'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(8, 4.2); ctx.lineTo(-5.5, 4.2); ctx.quadraticCurveTo(-9, 4.2, -8.4, 1.2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-3, 4.2); ctx.lineTo(-3, 2.6); ctx.moveTo(5, 4.2); ctx.lineTo(5, 2.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, 2.6); ctx.lineTo(7.5, 2.6); ctx.quadraticCurveTo(9.5, 2.4, 9, -4.5); ctx.quadraticCurveTo(8.6, -7, 6.4, -6.4); ctx.lineTo(4.2, -2); ctx.lineTo(-6, -2); ctx.closePath();
      ctx.fillStyle = linear(ctx, 0, -7, 0, 3, [[0, '#ff5a6a'], [1, '#7a0e1c']]); ctx.fill();
      // Santa
      disc(ctx, 5.2, -4.6, 2.5, '#d8243a'); disc(ctx, 4.4, -7.6, 1.45, '#f2c8a8');
      ctx.beginPath(); ctx.moveTo(3, -7.6); ctx.quadraticCurveTo(4.2, -4.4, 5.6, -7.2); ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(3, -8.3); ctx.lineTo(5.9, -8.3); ctx.lineTo(7.4, -10.4); ctx.closePath(); ctx.fillStyle = '#d8243a'; ctx.fill();
      disc(ctx, 7.5, -10.4, 0.55, '#ffffff'); ctx.fillStyle = '#ffffff'; ctx.fillRect(2.9, -8.6, 3.2, 0.7);
    });
  }
  function makeSleighFront(s) {
    return sprite(-10, -4, 20, 9, s, (ctx) => {
      ctx.beginPath(); ctx.moveTo(-7.4, 2.6); ctx.lineTo(6, 2.6); ctx.lineTo(6.4, -0.6); ctx.lineTo(-5, -0.6); ctx.quadraticCurveTo(-8.6, -0.8, -8.4, -3.2); ctx.quadraticCurveTo(-9.6, -1, -7.4, 2.6); ctx.closePath();
      ctx.fillStyle = linear(ctx, 0, -2, 0, 3, [[0, '#ff4a5a'], [1, '#8a0e1c']]); ctx.fill();
      stroke(ctx, [[-5.4, -0.3], [6.2, -0.3]], 0.5, '#ffd040');
      for (let i = 0; i < 4; i++) disc(ctx, -3.5 + i * 2.8, 1.2, 0.4, '#ffd040');
    });
  }
  function makeApron(s) {
    return sprite(6, 848, 244, 40, s, (ctx) => {
      const y0 = 852;
      ctx.save();
      blurShadow(ctx, 3, 0, -1.5, 'rgba(0,0,10,0.6)');
      path(ctx, [[8, y0 + 4], [96, y0], [144, y0], [232, y0 + 4], [232, 884], [8, 884]], true);
      ctx.fillStyle = linear(ctx, 0, y0, 0, 884, [[0, '#4a5268'], [0.1, '#2a2f40'], [1, '#14161f']]);
      ctx.fill();
      noShadow(ctx);
      stroke(ctx, [[8, y0 + 4], [96, y0], [144, y0], [232, y0 + 4]], 1.2, '#c6cee6');
      // name plate
      ctx.fillStyle = linear(ctx, 0, 862, 0, 878, [[0, '#d0283a'], [1, '#7a0e1c']]);
      ctx.fillRect(88, 862, 64, 16);
      ctx.strokeStyle = '#f0c050'; ctx.lineWidth = 0.8; ctx.strokeRect(88.5, 862.5, 63, 15);
      label(ctx, 'NORDLYS', 120, 870.5, 9, '#ffe7a8', { weight: 800, spacing: 0.6 });
      // instruction cards
      for (const [x, l1, l2, c2] of [[14, 'SHOOT THE', 'SKI JUMP!', '#2a4aa8'], [164, 'LIGHT THE', 'NORDLYS', '#1a7a42']]) {
        ctx.fillStyle = '#efe6cc'; ctx.fillRect(x, 860, 62, 18);
        ctx.fillStyle = 'rgba(0,0,0,0.1)'; ctx.fillRect(x, 876, 62, 2);
        label(ctx, l1, x + 31, 865, 5, '#7a0e1c', { weight: 800 });
        label(ctx, l2, x + 31, 872.5, 5.5, c2, { weight: 800 });
      }
      ctx.restore();
    });
  }

  // =====================================================================
  //   SPRITES
  // =====================================================================
  function makeBall(s, r, snow) {
    return sprite(-r - 0.5, -r - 0.5, r * 2 + 1, r * 2 + 1, s, (ctx) => {
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
      if (snow) {
        ctx.fillStyle = radial(ctx, -r * 0.35, -r * 0.4, r * 1.5, [[0, '#ffffff'], [0.55, '#e6eeff'], [1, '#8ea2d0']]);
        ctx.fill();
        const rr = rng(8); for (let i = 0; i < 14; i++) disc(ctx, (rr() - 0.5) * r * 1.4, (rr() - 0.5) * r * 1.4, 0.35, 'rgba(160,180,230,0.6)');
        return;
      }
      ctx.fillStyle = radial(ctx, -r * 0.3, -r * 0.35, r * 1.35, [[0, '#ffffff'], [0.22, '#e4e8f2'], [0.55, '#8c93a8'], [0.85, '#3a3f52'], [1, '#1c1f2c']]);
      ctx.fill();
      // reflected playfield (cool blue band) and a warm bounce light
      ctx.save(); ctx.clip();
      ctx.fillStyle = 'rgba(60,110,255,0.22)'; ctx.fillRect(-r, r * 0.2, r * 2, r * 0.45);
      ctx.fillStyle = radial(ctx, r * 0.4, r * 0.55, r * 0.8, [[0, 'rgba(255,200,140,0.35)'], [1, 'rgba(255,200,140,0)']]); ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
      // specular
      disc(ctx, -r * 0.38, -r * 0.42, r * 0.26, 'rgba(255,255,255,0.95)');
      disc(ctx, r * 0.35, r * 0.4, r * 0.1, 'rgba(255,255,255,0.5)');
      ctx.beginPath(); ctx.arc(0, 0, r - 0.15, 0, Math.PI * 2); ctx.lineWidth = 0.3; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
    });
  }
  function makeShadow(s, r) {
    return sprite(-r * 1.6, -r * 1.2, r * 3.2, r * 2.4, s, (ctx) => {
      ctx.save(); ctx.scale(1, 0.72);
      ctx.fillStyle = radial(ctx, 0, 0, r * 1.5, [[0, 'rgba(0,0,10,0.55)'], [0.6, 'rgba(0,0,10,0.25)'], [1, 'rgba(0,0,10,0)']]);
      ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 3.2);
      ctx.restore();
    });
  }
  // flipper drawn pointing along +x from the pivot (side flips it), lit from the top-left of the table
  function makeFlipper(s, f, side) {
    const L = f.len, r1 = f.r1, r2 = f.r2, pad = r1 + 2;
    const shape = (ctx, g) => {
      const a = Math.asin((r1 - r2) / L);
      ctx.beginPath();
      ctx.arc(0, 0, r1 + g, Math.PI / 2 + a, -Math.PI / 2 - a);
      ctx.arc(L, 0, r2 + g, -Math.PI / 2 - a, Math.PI / 2 + a);
      ctx.closePath();
    };
    const body = sprite(-pad, -pad, L + pad * 2, pad * 2, s, (ctx) => {
      // rubber ring
      shape(ctx, 0); ctx.fillStyle = '#7a0e1c'; ctx.fill();
      shape(ctx, -0.25); ctx.fillStyle = linear(ctx, 0, -r1, 0, r1, [[0, '#ff5a6a'], [0.5, '#d8243a'], [1, '#6a0a16']]); ctx.fill();
      // plastic body
      shape(ctx, -1.25);
      ctx.fillStyle = linear(ctx, 0, -r1, 0, r1, [[0, '#ffffff'], [0.45, '#e8ecf6'], [0.8, '#aab0c6'], [1, '#7c829a']]);
      ctx.fill();
      ctx.save(); shape(ctx, -1.25); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(2, -r1 * 0.55, L - 4, 0.6);
      ctx.restore();
      // pivot cap
      disc(ctx, 0, 0, 2.1, radial(ctx, -0.6, -0.7, 2.4, [[0, '#fff0b0'], [1, '#9a6a10']]));
      disc(ctx, 0, 0, 0.6, '#5a3a06');
    });
    const shadow = sprite(-pad - 1, -pad - 1, L + pad * 2 + 2, pad * 2 + 2, s, (ctx) => {
      ctx.save(); blurShadow(ctx, 2.2, 0, 0, 'rgba(0,0,12,0.6)'); shape(ctx, 0); ctx.fillStyle = 'rgba(0,0,12,0.5)'; ctx.fill(); ctx.restore();
    });
    return { body, shadow };
  }
  function makeBumper(s, col, lit) {
    const R = 11;
    const fam = { red: ['#5a0c18', '#c01a30', '#ff5868', '#ffd0d6'], gold: ['#5a3a08', '#c08a1c', '#ffd040', '#fff6cc'], blue: ['#0c1a50', '#2550c0', '#5a90ff', '#d6e6ff'] }[col];
    return sprite(-R - 3, -R - 3, R * 2 + 6, R * 2 + 6, s, (ctx) => {
      // skirt (metal ring)
      disc(ctx, 0, 0, R + 1.2, '#0b0d16');
      disc(ctx, 0, 0, R + 0.6, radial(ctx, -3, -4, R * 1.6, [[0, lit ? '#ffffff' : '#e8ecf8'], [0.6, lit ? '#e0e6ff' : '#9aa2ba'], [1, '#4a5066']]));
      // bauble body
      ctx.beginPath(); ctx.arc(0, 0, R - 1.6, 0, Math.PI * 2);
      ctx.fillStyle = radial(ctx, -2.8, -3.2, R * 1.3, [[0, lit ? '#ffffff' : fam[3]], [0.25, lit ? fam[3] : fam[2]], [0.6, lit ? fam[2] : fam[1]], [1, fam[0]]]);
      ctx.fill();
      // pattern ring of stars
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; disc(ctx, Math.cos(a) * 6.2, Math.sin(a) * 6.2, 0.7, lit ? '#ffffff' : rgba(fam[3], 0.75)); }
      // gold cap
      disc(ctx, 0, 0, 2.6, radial(ctx, -0.7, -0.9, 3, [[0, '#fff6c8'], [0.6, '#e0a830'], [1, '#7a5010']]));
      disc(ctx, -3.6, -4, 1.4, 'rgba(255,255,255,0.85)');
    });
  }
  function makePresent(s, d, colHex, ribbonHex, up) {
    const ux = d.dx / Math.sqrt(d.len2), uy = d.dy / Math.sqrt(d.len2);
    const nx = -uy, ny = ux, sgn = nx < 0 ? 1 : -1, fx = nx * sgn, fy = ny * sgn;
    const Lr = Math.sqrt(d.len2);
    const minx = Math.min(d.ax, d.bx) - 7, miny = Math.min(d.ay, d.by) - 7;
    return sprite(minx, miny, Math.abs(d.dx) + 14, Math.abs(d.dy) + 14, s, (ctx) => {
      ctx.save();
      ctx.translate(d.ax, d.ay);
      ctx.transform(ux, uy, fx, fy, 0, 0);
      const depth = up ? 5 : 1.4;
      if (up) { blurShadow(ctx, 1.5, 0.8, 1.2); }
      ctx.fillStyle = up ? colHex : '#14182a';
      ctx.fillRect(-0.3, -1.8, Lr + 0.6, depth + 1.8);
      noShadow(ctx);
      if (up) {
        ctx.fillStyle = linear(ctx, 0, -1.8, 0, depth, [[0, 'rgba(255,255,255,0.35)'], [0.4, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.25)']]);
        ctx.fillRect(-0.3, -1.8, Lr + 0.6, depth + 1.8);
        ctx.fillStyle = ribbonHex; ctx.fillRect(Lr / 2 - 0.8, -1.8, 1.6, depth + 1.8); ctx.fillRect(-0.3, depth / 2 - 1.3, Lr + 0.6, 1.4);
        disc(ctx, Lr / 2 - 1.3, -1.6, 1.1, ribbonHex); disc(ctx, Lr / 2 + 1.3, -1.6, 1.1, ribbonHex);
      }
      ctx.restore();
    });
  }
  function makeBell(s, d, hit) {
    const cx = (d.ax + d.bx) / 2, cy = (d.ay + d.by) / 2;
    return sprite(cx - 7, cy - 6, 14, 12, s, (ctx) => {
      // a golden bell seen from the front, its rim being the target face
      blurShadow(ctx, 1.2, 0.6, 1);
      ctx.beginPath(); ctx.moveTo(cx - 5.4, cy + 1.4); ctx.quadraticCurveTo(cx - 4.4, cy - 4.5, cx, cy - 4.8); ctx.quadraticCurveTo(cx + 4.4, cy - 4.5, cx + 5.4, cy + 1.4); ctx.closePath();
      ctx.fillStyle = linear(ctx, cx - 5, 0, cx + 5, 0, hit ? [[0, '#ffffff'], [1, '#ffe08a']] : [[0, '#fff0a8'], [0.4, '#e8b030'], [1, '#8a5a10']]);
      ctx.fill();
      noShadow(ctx);
      stroke(ctx, [[cx - 5.6, cy + 1.2], [cx + 5.6, cy + 1.2]], 1.4, hit ? '#ffffff' : '#c89020');
      disc(ctx, cx, cy + 2.4, 1, '#6a4008');
      disc(ctx, cx - 2, cy - 2.4, 0.8, 'rgba(255,255,255,0.8)');
    });
  }
  function makeKTarget(s, d, hit) {
    const minx = Math.min(d.ax, d.bx) - 4, miny = Math.min(d.ay, d.by) - 4;
    return sprite(minx, miny, Math.abs(d.dx) + 8, Math.abs(d.dy) + 8, s, (ctx) => {
      stroke(ctx, [[d.ax, d.ay], [d.bx, d.by]], 3.2, '#0b0d16');
      stroke(ctx, [[d.ax, d.ay], [d.bx, d.by]], 2.2, hit ? '#ffffff' : '#30e070');
      ctx.save(); ctx.translate(-0.3, -0.3); stroke(ctx, [[d.ax, d.ay], [d.bx, d.by]], 0.6, 'rgba(255,255,255,0.7)'); ctx.restore();
    });
  }
  // a reindeer target: a wooden plate with the letter, a red rubber face
  function makeRenTarget(s, d, hit) {
    const minx = Math.min(d.ax, d.bx) - 6, miny = Math.min(d.ay, d.by) - 6;
    const L = Math.sqrt(d.len2), ux = d.dx / L, uy = d.dy / L, nx = uy, ny = -ux;
    return sprite(minx, miny, Math.abs(d.dx) + 12, Math.abs(d.dy) + 12, s, (ctx) => {
      const a = [d.ax, d.ay], b = [d.bx, d.by];
      blurShadow(ctx, 1.2, 0.6, 1);
      stroke(ctx, [a, b], 3.4, '#0b0d16');
      noShadow(ctx);
      stroke(ctx, [a, b], 2.5, hit ? '#ffffff' : '#c8202e');
      ctx.save(); ctx.translate(-0.3, -0.3); stroke(ctx, [a, b], 0.6, 'rgba(255,255,255,0.65)'); ctx.restore();
      const cx = (d.ax + d.bx) / 2 + nx * 3.2, cy = (d.ay + d.by) / 2 + ny * 3.2;
      disc(ctx, cx, cy, 2.4, hit ? '#fff2cc' : '#6a3a18');
      label(ctx, d.id, cx, cy + 0.15, 3.2, hit ? '#7a1a14' : '#ffe7a8', { weight: 800 });
    });
  }
  function makeSleigh(s) {
    const S = G.TABLE.sleighToy, hw = S.len / 2 + S.rad;
    return sprite(-hw - 2, -S.rad - 4, hw * 2 + 4, S.rad * 2 + 8, s, (ctx) => {
      blurShadow(ctx, 2, 1.2, 2);
      // runners
      ctx.beginPath(); ctx.moveTo(-hw, 3.2); ctx.lineTo(hw - 2, 3.2); ctx.quadraticCurveTo(hw + 1.5, 3.2, hw + 0.5, -1); ctx.lineWidth = 1; ctx.strokeStyle = '#ffd040'; ctx.stroke();
      // body
      ctx.beginPath(); ctx.moveTo(-hw + 1, -3); ctx.lineTo(hw - 4, -3); ctx.quadraticCurveTo(hw, -3, hw - 1, 2.4); ctx.lineTo(-hw + 2, 2.4); ctx.quadraticCurveTo(-hw - 1, 0, -hw + 1, -3); ctx.closePath();
      ctx.fillStyle = linear(ctx, 0, -3, 0, 2.4, [[0, '#ff4a5a'], [1, '#8a0e1c']]); ctx.fill();
      noShadow(ctx);
      // gold trim, a sack of presents and the driver
      stroke(ctx, [[-hw + 1, -2.6], [hw - 4, -2.6]], 0.6, '#ffd040');
      disc(ctx, -hw + 4.5, -2.5, 2.6, '#7a4a20');
      ctx.fillStyle = '#2ee070'; ctx.fillRect(-hw + 2.6, -5.6, 2.4, 2.4); ctx.fillStyle = '#3d8bff'; ctx.fillRect(-hw + 4.8, -5.2, 2.2, 2.2);
      disc(ctx, 2, -3.6, 2, '#e0283c'); disc(ctx, 2, -5.6, 1.2, '#f2c4a0'); disc(ctx, 2, -6.7, 0.9, '#e0283c'); disc(ctx, 2.9, -7.2, 0.45, '#ffffff');
    });
  }
  function makeFlasher(s, col, lit) {
    const f = FAM[col];
    return sprite(-5, -5, 10, 10, s, (ctx) => {
      blurShadow(ctx, 1.5, 0.8, 1.2);
      disc(ctx, 0, 0, 3.6, '#20242e');
      noShadow(ctx);
      disc(ctx, 0, 0, 3.1, radial(ctx, -1, -1.2, 4, lit ? [[0, '#ffffff'], [0.4, f[2]], [1, f[1]]] : [[0, mix(f[1], '#ffffff', 0.3)], [0.5, mix(f[1], '#000000', 0.35)], [1, mix(f[0], '#000000', 0.3)]]));
      disc(ctx, -1.1, -1.3, 0.9, 'rgba(255,255,255,0.8)');
    });
  }
  function makeAuroraTex(s) {
    // vertical curtain streaks: green body, violet tops; drawn in thin columns at run time
    const w = 64, h = 56;
    const [cv, x] = G.makeCanvas(w, h);
    const img = x.createImageData(w, h);
    for (let i = 0; i < w; i++) {
      const streak = 0.6 + 0.4 * Math.sin(i * 0.21 + Math.sin(i * 0.07) * 2.2);
      for (let j = 0; j < h; j++) {
        const k = j / h;
        let r, g, b, a;
        if (k < 0.35) { const u = k / 0.35; r = 150 - 60 * u; g = 70 + 120 * u; b = 255 - 120 * u; a = u * 0.8; }
        else { const u = (k - 0.35) / 0.65; r = 60 - 30 * u; g = 255 - 40 * u; b = 150 - 40 * u; a = 0.8 + 0.2 * Math.sin(u * Math.PI) - (u > 0.92 ? (u - 0.92) * 8 : 0); }
        a *= streak;
        const o = (j * w + i) * 4;
        img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = Math.max(0, Math.min(255, a * 255));
      }
    }
    x.putImageData(img, 0, 0);
    return cv;
  }

  G.art = {
    LAMPS, FLASHERS, FAM, FONT,
    built: null,
    // build everything for a given table scale (canvas px per table unit)
    build(s, retro) {
      const t0 = performance.now();
      S = s; RETRO = !!retro;
      const T = G.TABLE;
      const A = {};
      A.s = s; A.retro = RETRO;
      A.base = new Layer(s, paintBase);
      // over the ball, by height: 1 = ski jump wire, chimney wireform, bridge, apron; 2 = the tram viaduct and helix
      A.over = [].concat(makeWire(T.ramp.wire, T.rz.skiWire, s, 3.6, 1.15), makeWire(T.vuk.path, T.rz.vuk, s, 3, 1), makeBridge(s), [makeApron(s)]);
      A.over2 = makeTram(s);
      A.sleighTeam = [makeSleighTeam(s, 0), makeSleighTeam(s, 1)];
      A.sleighFront = makeSleighFront(s);
      A.ball = makeBall(s, T.ballR, false);
      A.snowball = makeBall(s, T.captive.r, true);
      A.shadow = makeShadow(s, T.ballR);
      A.flip = T.flippers.map((f) => makeFlipper(s, f, f.side));
      A.bumper = {};
      for (const col of ['red', 'gold', 'blue']) A.bumper[col] = [makeBumper(s, col, false), makeBumper(s, col, true)];
      const w = new G.World(T);
      const pcols = [['#e0283c', '#ffe08a'], ['#22a05a', '#ff4050'], ['#3a6ae0', '#f4f4ff']];
      A.presents = w.drops.map((d, i) => ({ up: makePresent(s, d, pcols[i][0], pcols[i][1], true), down: makePresent(s, d, pcols[i][0], pcols[i][1], false) }));
      A.standups = w.standups.map((d) => (d.id === 'K' ? { up: makeKTarget(s, d, false), hit: makeKTarget(s, d, true) } : ['R', 'E', 'N'].indexOf(d.id) >= 0 ? { up: makeRenTarget(s, d, false), hit: makeRenTarget(s, d, true) } : { up: makeBell(s, d, false), hit: makeBell(s, d, true) }));
      A.lamps = {};
      for (const L of LAMPS) A.lamps[L.id] = makeLampOn(L, s);
      A.glow = {};
      for (const c of Object.keys(FAM)) A.glow[c] = makeGlow(c, s, 12);
      A.bigGlow = {};
      for (const c of ['white', 'gold', 'red', 'blue', 'green', 'purple', 'cyan', 'orange']) A.bigGlow[c] = makeGlow(c, s, 40);
      A.sleigh = makeSleigh(s);
      A.flashers = {};
      for (const F of FLASHERS) A.flashers[F.id] = [makeFlasher(s, F.col, false), makeFlasher(s, F.col, true)];
      A.auroraTex = makeAuroraTex(s);
      // sky clip for the aurora
      const sky = new Path2D();
      sky.moveTo(T.top[0][0], T.top[0][1]);
      for (const q of T.top) sky.lineTo(q[0], q[1]);
      for (let x = 248; x >= 8; x -= 4) sky.lineTo(x, ridgeFar(x) + 2);
      sky.closePath();
      A.skyPath = sky;
      A.ms = Math.round(performance.now() - t0);
      this.built = A;
      G.log('art built s=' + s.toFixed(2) + (RETRO ? ' 1992' : '') + ' in ' + A.ms + ' ms');
      return A;
    },
    lampPath,
  };
})();
