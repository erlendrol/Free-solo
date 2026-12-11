'use strict';
/* Bakgrunnen til kalenderen: nattehimmel med stjerner og måne, levende nordlys, Trondheim i snø
 * (Tyholt-tårnet, Nidarosdomen i flomlys, Bakklandet-bryggene langs Nidelva), snøfall man kan børste
 * i, og et gnistlag (#fx) over lukene. Statiske lag tegnes bare ved endring av størrelse. */
(function () {
  const $ = (id) => document.getElementById(id);
  const cv = { sky: $('sky'), aurora: $('aurora'), town: $('town'), snow: $('snow'), fx: $('fx') };
  const cx = {};
  for (const k in cv) cx[k] = cv[k].getContext('2d');
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  let W = 0, H = 0, dpr = 1, sdpr = 1, L = null, t = 0;
  const S = (window.Scene = { onSkyTap: null });

  // ---------- helpers ----------
  function rng(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let r = Math.imul(a ^ (a >>> 15), 1 | a);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hex(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, k) {
    const A = hex(a), B = hex(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
  }
  function rgba(h, a) { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; }
  function lin(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); for (const [o, col] of stops) g.addColorStop(o, col); return g; }
  function rad(c, x, y, r0, r1, stops) { const g = c.createRadialGradient(x, y, r0, x, y, r1); for (const [o, col] of stops) g.addColorStop(o, col); return g; }
  function poly(c, pts) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); }
  function glow(c, x, y, r, col, a) {
    c.save(); c.globalCompositeOperation = 'lighter';
    c.fillStyle = rad(c, x, y, 0, r, [[0, rgba(col, a)], [0.4, rgba(col, a * 0.35)], [1, rgba(col, 0)]]);
    c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
  }
  function sizeCanvas(el, w, h, k) {
    const pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k));
    if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph; }
  }

  // ---------- layout of the town band ----------
  function computeLayout() {
    const portrait = H > W * 1.05;
    const u = Math.max(1.45, Math.min(H * 0.0034, W / 150, 3.5)); // px per design unit, the band is 100 units tall
    const top = H - 100 * u;
    return {
      u, portrait, top,
      bank: top + 64 * u, // building base / quay
      fg: top + 87 * u, // near snow bank starts
      // centre of the cathedral's west front: on wide screens out to the right, beside the doors
      cath: portrait ? W * 0.66 : Math.max(W * 0.62, W - 74 * u),
      tyholt: portrait ? W * 0.13 : W * 0.075,
      moon: portrait ? { x: W * 0.8, y: Math.max(H * 0.24, 200), r: Math.max(13, Math.min(W, H) * 0.04) } : { x: W * 0.86, y: H * 0.2, r: Math.max(13, Math.min(34, Math.min(W, H) * 0.04)) },
      lights: [], // warm window lights (for river streaks)
      redLight: null,
    };
  }

  // ---------- sky (static) ----------
  let twinkles = [];
  function drawSky() {
    const c = cx.sky;
    sizeCanvas(cv.sky, W, H, dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = lin(c, 0, 0, 0, H, [[0, '#02030b'], [0.3, '#050a26'], [0.62, '#0b1745'], [0.85, '#14245a'], [1, '#1a2c66']]);
    c.fillRect(0, 0, W, H);
    // faint warm city glow at the horizon
    c.fillStyle = rad(c, L.cath, L.bank, 0, Math.max(W, H) * 0.75, [[0, 'rgba(255,170,110,0.14)'], [0.5, 'rgba(255,150,110,0.04)'], [1, 'rgba(255,150,110,0)']]);
    c.fillRect(0, 0, W, H);
    const r = rng(7);
    const n = Math.round((W * H) / 1500);
    twinkles = [];
    for (let i = 0; i < n; i++) {
      const x = r() * W, y = Math.pow(r(), 1.25) * L.bank;
      const fade = 1 - Math.min(1, y / L.bank) * 0.75;
      const m = r();
      const s = m < 0.88 ? 0.45 + r() * 0.55 : 0.9 + r() * 0.8;
      const a = (0.3 + r() * 0.7) * fade;
      c.fillStyle = `rgba(${215 + r() * 40 | 0},${225 + r() * 30 | 0},255,${a.toFixed(3)})`;
      c.beginPath(); c.arc(x, y, s, 0, Math.PI * 2); c.fill();
      if (m > 0.965) glow(c, x, y, s * 7, '#c8d8ff', 0.35 * fade);
      if (m > 0.9 && twinkles.length < 50) twinkles.push({ x, y, s: s + 0.4, p: r() * 6.28, f: 0.6 + r() * 1.6 });
    }
    // moon
    const M = L.moon;
    glow(c, M.x, M.y, M.r * 7, '#fff2cf', 0.16);
    glow(c, M.x, M.y, M.r * 2.6, '#fff6dc', 0.22);
    c.fillStyle = rad(c, M.x - M.r * 0.3, M.y - M.r * 0.3, 0, M.r * 1.1, [[0, '#fffdf2'], [0.6, '#f3ebc8'], [1, '#d2c79a']]);
    c.beginPath(); c.arc(M.x, M.y, M.r, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(160,150,110,0.22)';
    for (const [dx, dy, rr] of [[-0.3, -0.15, 0.22], [0.25, 0.2, 0.17], [0.05, -0.45, 0.1], [-0.15, 0.4, 0.12], [0.42, -0.2, 0.08]]) {
      c.beginPath(); c.arc(M.x + dx * M.r, M.y + dy * M.r, rr * M.r, 0, Math.PI * 2); c.fill();
    }
  }

  // ---------- aurora (animated, low resolution, stretched by CSS) ----------
  const AW = 200, AH = 100;
  const strips = [];
  function strip(stops) {
    const s = document.createElement('canvas'); s.width = 1; s.height = 64;
    const c = s.getContext('2d');
    c.fillStyle = lin(c, 0, 0, 0, 64, stops); c.fillRect(0, 0, 1, 64);
    return s;
  }
  const BANDS = [
    { y: 0.7, h: 0.5, a: 0.8, f1: 0.9, f2: 2.3, f3: 1.6, s1: 0.16, s2: 0.11, s3: 0.35, ph: 0.4, x0: -0.1, x1: 1.1, k: 0 },
    { y: 0.52, h: 0.42, a: 0.5, f1: 1.3, f2: 3.1, f3: 2.2, s1: 0.12, s2: 0.17, s3: 0.27, ph: 2.1, x0: 0.15, x1: 0.95, k: 1 },
    { y: 0.38, h: 0.3, a: 0.35, f1: 0.7, f2: 1.9, f3: 1.1, s1: 0.09, s2: 0.13, s3: 0.22, ph: 4.2, x0: 0.45, x1: 1.15, k: 2 },
  ];
  function initAurora() {
    cv.aurora.width = AW; cv.aurora.height = AH;
    strips[0] = strip([[0, 'rgba(160,80,255,0)'], [0.3, 'rgba(150,90,255,0.32)'], [0.62, 'rgba(50,225,190,0.65)'], [0.9, 'rgba(120,255,170,1)'], [1, 'rgba(120,255,170,0)']]);
    strips[1] = strip([[0, 'rgba(255,90,200,0)'], [0.35, 'rgba(190,90,255,0.45)'], [0.75, 'rgba(70,200,255,0.6)'], [0.94, 'rgba(110,255,200,0.9)'], [1, 'rgba(110,255,200,0)']]);
    strips[2] = strip([[0, 'rgba(120,255,200,0)'], [0.5, 'rgba(80,240,200,0.35)'], [0.92, 'rgba(150,255,190,0.8)'], [1, 'rgba(150,255,190,0)']]);
  }
  function drawAurora(time) {
    const c = cx.aurora;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.clearRect(0, 0, AW, AH);
    c.globalCompositeOperation = 'lighter';
    const TAU = Math.PI * 2;
    for (const b of BANDS) {
      const drift = 0.08 * Math.sin(time * 0.05 + b.ph);
      for (let x = 0; x < AW; x++) {
        const p = x / AW;
        const e0 = (p - (b.x0 + drift)) / 0.18, e1 = ((b.x1 + drift) - p) / 0.18;
        const env = Math.max(0, Math.min(1, e0, e1));
        if (env <= 0) continue;
        const y = AH * (b.y + 0.1 * Math.sin(p * b.f1 * TAU + time * b.s1 + b.ph) + 0.045 * Math.sin(p * b.f2 * TAU - time * b.s2 * 1.7));
        const h = AH * b.h * (0.65 + 0.35 * Math.sin(p * 7.1 + time * 0.31 + b.ph * 2));
        let a = b.a * env * (0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(p * b.f3 * TAU + time * b.s3 + b.ph), 1.5));
        a *= 0.85 + 0.15 * Math.sin(x * 1.37 + time * 1.3 + b.ph * 5); // fine rays
        if (a < 0.015) continue;
        c.globalAlpha = Math.min(1, a);
        c.drawImage(strips[b.k], x - 0.4, y - h, 2.2, h);
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }

  // ---------- town (static) ----------
  const HOUSE = ['#b04a33', '#d3a24a', '#e2d6bd', '#3f6c9e', '#8e302c', '#e6bf5e', '#557f66', '#c07a3e', '#d8d0c0', '#9a3a34'];
  const NIGHT = '#0a1236';

  function spruce(c, x, y, h, snowy) {
    const w = h * 0.42;
    c.fillStyle = '#0b1d2c';
    c.fillRect(x - h * 0.03, y - h * 0.12, h * 0.06, h * 0.14);
    for (let i = 0; i < 4; i++) {
      const ty = y - h * (0.12 + i * 0.21), tw = w * (1 - i * 0.2), th = h * 0.38;
      poly(c, [x, ty - th, x + tw / 2, ty, x - tw / 2, ty]);
      c.fillStyle = lin(c, x - tw / 2, 0, x + tw / 2, 0, [[0, '#123a3e'], [0.55, '#0d2b33'], [1, '#081a24']]);
      c.fill();
      if (snowy) {
        c.strokeStyle = 'rgba(225,235,255,0.85)'; c.lineWidth = Math.max(0.8, h * 0.035); c.lineCap = 'round';
        c.beginPath(); c.moveTo(x - tw * 0.42, ty - th * 0.06); c.quadraticCurveTo(x - tw * 0.15, ty - th * 0.22, x + tw * 0.05, ty - th * 0.12); c.stroke();
        c.beginPath(); c.moveTo(x + tw * 0.12, ty - th * 0.3); c.lineTo(x + tw * 0.4, ty - th * 0.06); c.stroke();
      }
    }
    if (snowy) { c.fillStyle = '#e8f0ff'; c.beginPath(); c.arc(x, y - h * 0.98, h * 0.03, 0, Math.PI * 2); c.fill(); }
  }

  function hills(c, base, amp, f, ph, top, bottom, rim) {
    const pts = [];
    for (let x = -10; x <= W + 10; x += 6) {
      const y = base - amp * (0.55 + 0.28 * Math.sin(x * f + ph) + 0.17 * Math.sin(x * f * 2.7 + ph * 1.9) + 0.06 * Math.sin(x * f * 7.3 + ph));
      pts.push(x, y);
    }
    c.beginPath(); c.moveTo(-10, H + 10);
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.lineTo(W + 10, H + 10); c.closePath();
    c.fillStyle = lin(c, 0, base - amp, 0, base + amp * 1.5, [[0, top], [1, bottom]]);
    c.fill();
    if (rim) {
      c.beginPath(); for (let i = 0; i < pts.length; i += 2) (i ? c.lineTo : c.moveTo).call(c, pts[i], pts[i + 1]);
      c.strokeStyle = rim; c.lineWidth = 1.2; c.stroke();
    }
    return (x) => base - amp * (0.55 + 0.28 * Math.sin(x * f + ph) + 0.17 * Math.sin(x * f * 2.7 + ph * 1.9) + 0.06 * Math.sin(x * f * 7.3 + ph));
  }

  function tyholt(c, x, g, u) {
    const top = g - 40 * u;
    c.fillStyle = lin(c, x - u, 0, x + u, 0, [[0, '#cdd6f2'], [0.5, '#9aa6cc'], [1, '#5c6894']]);
    poly(c, [x - 0.9 * u, g, x - 0.55 * u, top + 8 * u, x + 0.55 * u, top + 8 * u, x + 0.9 * u, g]); c.fill();
    // restaurant drum and the smaller ring
    c.fillStyle = lin(c, x - 3 * u, 0, x + 3 * u, 0, [[0, '#d6def6'], [0.6, '#8d99c2'], [1, '#56628e']]);
    c.beginPath(); c.ellipse(x, top + 10.5 * u, 3.2 * u, 1.3 * u, 0, 0, Math.PI * 2); c.fill();
    c.fillRect(x - 3.2 * u, top + 8.6 * u, 6.4 * u, 1.9 * u);
    c.beginPath(); c.ellipse(x, top + 8.6 * u, 3.2 * u, 1 * u, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffd88a';
    for (let i = -2; i <= 2; i++) c.fillRect(x + i * 1.15 * u - 0.3 * u, top + 9.1 * u, 0.6 * u, 0.7 * u);
    glow(c, x, top + 9.5 * u, 6 * u, '#ffc66a', 0.25);
    c.fillStyle = '#b8c2e4';
    c.beginPath(); c.ellipse(x, top + 5.5 * u, 1.6 * u, 0.6 * u, 0, 0, Math.PI * 2); c.fill();
    c.fillRect(x - 0.35 * u, top - 2 * u, 0.7 * u, 10 * u);
    c.fillRect(x - 0.15 * u, top - 7 * u, 0.3 * u, 6 * u);
    L.redLight = { x, y: top - 7 * u };
  }

  function cathedral(c, X, B, u) {
    // the nave and choir behind (to the right of) the west front
    const stoneHi = '#b9a58a', stoneMid = '#6f6f86', stoneLo = '#3a4370';
    const copper = (x0, x1) => lin(c, x0, 0, x1, 0, [[0, '#62c2a2'], [0.45, '#3d9479'], [1, '#1f5a4c']]);
    const wall = (y0, y1) => lin(c, 0, y1, 0, y0, [[0, stoneHi], [0.45, stoneMid], [1, stoneLo]]);
    // choir (octagonal east end)
    c.fillStyle = wall(B - 22 * u, B);
    c.fillRect(X + 62 * u, B - 21 * u, 14 * u, 21 * u);
    poly(c, [X + 61 * u, B - 21 * u, X + 69 * u, B - 31 * u, X + 77 * u, B - 21 * u]); c.fillStyle = copper(X + 61 * u, X + 77 * u); c.fill();
    // nave wall + roof
    c.fillStyle = wall(B - 27 * u, B);
    c.fillRect(X + 18 * u, B - 26 * u, 46 * u, 26 * u);
    poly(c, [X + 18 * u, B - 26 * u, X + 21 * u, B - 34 * u, X + 63 * u, B - 34 * u, X + 66 * u, B - 26 * u]);
    c.fillStyle = lin(c, 0, B - 34 * u, 0, B - 26 * u, [[0, '#57b597'], [1, '#22604f']]); c.fill();
    c.strokeStyle = 'rgba(235,242,255,0.9)'; c.lineWidth = 1.1 * u; c.lineCap = 'round';
    c.beginPath(); c.moveTo(X + 21.5 * u, B - 33.6 * u); c.lineTo(X + 62.5 * u, B - 33.6 * u); c.stroke();
    c.strokeStyle = 'rgba(225,235,255,0.55)'; c.lineWidth = 0.5 * u;
    for (let i = 0; i < 9; i++) { const xx = X + (23 + i * 4.6) * u; c.beginPath(); c.moveTo(xx, B - 33 * u); c.lineTo(xx + 0.8 * u, B - 28 * u); c.stroke(); }
    // nave windows (warm)
    for (let i = 0; i < 6; i++) {
      const wx = X + (24 + i * 6.6) * u, wy = B - 21 * u;
      c.fillStyle = '#2a2436';
      c.beginPath(); c.moveTo(wx, wy + 11 * u); c.lineTo(wx, wy + 1.4 * u); c.arc(wx + 1.3 * u, wy + 1.4 * u, 1.3 * u, Math.PI, 0); c.lineTo(wx + 2.6 * u, wy + 11 * u); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,200,120,0.85)';
      c.fillRect(wx + 0.5 * u, wy + 1.6 * u, 1.6 * u, 8.8 * u);
      glow(c, wx + 1.3 * u, wy + 6 * u, 5 * u, '#ffb85a', 0.22);
      L.lights.push({ x: wx + 1.3 * u, a: 0.5 });
    }
    // crossing tower with the tall copper spire
    const tx0 = X + 36 * u, tx1 = X + 46 * u, tm = (tx0 + tx1) / 2;
    c.fillStyle = wall(B - 46 * u, B - 26 * u);
    c.fillRect(tx0, B - 45 * u, tx1 - tx0, 19 * u);
    c.fillStyle = '#2b2a3e';
    for (let i = 0; i < 3; i++) c.fillRect(tx0 + (1.4 + i * 3) * u, B - 42 * u, 1.3 * u, 4 * u);
    poly(c, [tx0 - 0.6 * u, B - 45 * u, tm, B - 82 * u, tx1 + 0.6 * u, B - 45 * u]);
    c.fillStyle = copper(tx0, tx1); c.fill();
    c.strokeStyle = 'rgba(235,242,255,0.8)'; c.lineWidth = 0.55 * u;
    c.beginPath(); c.moveTo(tm, B - 81 * u); c.lineTo(tx0 + 0.6 * u, B - 46 * u); c.stroke();
    c.fillStyle = '#e8d9a0'; c.fillRect(tm - 0.15 * u, B - 86 * u, 0.3 * u, 4.5 * u); c.fillRect(tm - 1 * u, B - 84.8 * u, 2 * u, 0.3 * u);
    // west front (facing us), floodlit from below
    const f0 = X - 20 * u, f1 = X + 20 * u;
    c.fillStyle = wall(B - 38 * u, B);
    c.fillRect(f0, B - 36 * u, f1 - f0, 36 * u);
    for (const [a, b] of [[f0 - 1.5 * u, f0 + 8 * u], [f1 - 8 * u, f1 + 1.5 * u]]) {
      c.fillStyle = wall(B - 48 * u, B);
      c.fillRect(a, B - 46 * u, b - a, 46 * u);
      poly(c, [a - 0.6 * u, B - 46 * u, (a + b) / 2, B - 57 * u, b + 0.6 * u, B - 46 * u]);
      c.fillStyle = copper(a, b); c.fill();
      c.strokeStyle = 'rgba(235,242,255,0.85)'; c.lineWidth = 0.7 * u;
      c.beginPath(); c.moveTo(a - 0.4 * u, B - 46.2 * u); c.lineTo(b + 0.4 * u, B - 46.2 * u); c.stroke();
      c.fillStyle = '#e8d9a0'; c.fillRect((a + b) / 2 - 0.12 * u, B - 60 * u, 0.24 * u, 3.2 * u);
      // tower windows
      c.fillStyle = '#29283c';
      c.fillRect(a + (b - a) * 0.35, B - 42 * u, (b - a) * 0.3, 4.5 * u);
    }
    // parapet with pinnacles and snow
    c.fillStyle = '#56607f';
    for (let i = 0; i <= 10; i++) { const px = f0 + 8 * u + i * 2.4 * u; poly(c, [px - 0.5 * u, B - 36 * u, px, B - 38.6 * u, px + 0.5 * u, B - 36 * u]); c.fill(); }
    c.strokeStyle = 'rgba(235,242,255,0.9)'; c.lineWidth = 0.8 * u;
    c.beginPath(); c.moveTo(f0 + 8 * u, B - 36 * u); c.lineTo(f1 - 8 * u, B - 36 * u); c.stroke();
    // rows of statue niches
    for (let row = 0; row < 3; row++) {
      const ny = B - (31.5 - row * 5.2) * u;
      for (let i = 0; i < 12; i++) {
        const nx = f0 + 2.4 * u + i * 3.05 * u;
        if (row === 0 && i > 3 && i < 8) continue; // rose window
        c.fillStyle = 'rgba(30,30,52,0.55)';
        c.beginPath(); c.moveTo(nx, ny + 3.6 * u); c.lineTo(nx, ny + 0.8 * u); c.arc(nx + 0.8 * u, ny + 0.8 * u, 0.8 * u, Math.PI, 0); c.lineTo(nx + 1.6 * u, ny + 3.6 * u); c.closePath(); c.fill();
        c.fillStyle = 'rgba(230,215,180,0.35)'; c.fillRect(nx + 0.55 * u, ny + 1.3 * u, 0.5 * u, 2 * u);
      }
    }
    // rose window
    const ry = B - 27.5 * u, rr = 5 * u;
    c.fillStyle = '#3a3448'; c.beginPath(); c.arc(X, ry, rr + 0.8 * u, 0, Math.PI * 2); c.fill();
    c.fillStyle = rad(c, X, ry, 0, rr, [[0, '#ffe7a0'], [0.35, '#d060e0'], [0.75, '#4a60e0'], [1, '#202a60']]);
    c.beginPath(); c.arc(X, ry, rr, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(40,30,60,0.7)'; c.lineWidth = 0.35 * u;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.beginPath(); c.moveTo(X, ry); c.lineTo(X + Math.cos(a) * rr, ry + Math.sin(a) * rr); c.stroke(); }
    c.beginPath(); c.arc(X, ry, rr * 0.45, 0, Math.PI * 2); c.stroke();
    glow(c, X, ry, rr * 3, '#e0a0ff', 0.28);
    // portals
    for (const [px, pw, ph] of [[X, 6 * u, 9 * u], [X - 11 * u, 3.6 * u, 6 * u], [X + 11 * u, 3.6 * u, 6 * u]]) {
      c.fillStyle = '#2b2132';
      c.beginPath(); c.moveTo(px - pw / 2, B); c.lineTo(px - pw / 2, B - ph + pw / 2); c.arc(px, B - ph + pw / 2, pw / 2, Math.PI, 0); c.lineTo(px + pw / 2, B); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,190,110,0.75)';
      c.beginPath(); c.moveTo(px - pw * 0.32, B); c.lineTo(px - pw * 0.32, B - ph + pw / 2); c.arc(px, B - ph + pw / 2, pw * 0.32, Math.PI, 0); c.lineTo(px + pw * 0.32, B); c.closePath(); c.fill();
      glow(c, px, B - ph * 0.4, pw * 1.6, '#ffb060', 0.3);
      L.lights.push({ x: px, a: 0.8 });
    }
    // floodlight pool at the foot of the facade
    glow(c, X, B, 34 * u, '#ffcf8a', 0.12);
  }

  function wharfHouse(c, x, w, h, col, B, u, r) {
    const g = w * (0.5 + r() * 0.12);
    const top = B - h;
    // stilts in the river
    c.fillStyle = '#1a1622';
    for (let px = x + 0.6 * u; px < x + w - 0.5 * u; px += 2.4 * u) c.fillRect(px, B - 0.5 * u, 0.7 * u, 5.5 * u);
    c.fillStyle = '#231c24'; c.fillRect(x - 0.2 * u, B - 0.6 * u, w + 0.4 * u, 1.4 * u);
    // gable wall
    poly(c, [x, B, x, top, x + w / 2, top - g, x + w, top, x + w, B]);
    c.fillStyle = lin(c, 0, top - g, 0, B, [[0, mix(col, NIGHT, 0.6)], [0.55, mix(col, NIGHT, 0.4)], [1, mix(col, NIGHT, 0.22)]]);
    c.fill();
    // boards
    c.save(); c.clip();
    c.strokeStyle = 'rgba(0,0,20,0.16)'; c.lineWidth = Math.max(0.6, 0.22 * u);
    for (let bx = x + 1.1 * u; bx < x + w; bx += 1.1 * u) { c.beginPath(); c.moveTo(bx, top - g); c.lineTo(bx, B); c.stroke(); }
    c.fillStyle = 'rgba(0,0,25,0.22)'; c.fillRect(x + w - 1.2 * u, top - g, 1.2 * u, h + g); // shade
    c.restore();
    // roof edges with a thick snow cap
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = '#231619'; c.lineWidth = 1.4 * u;
    c.beginPath(); c.moveTo(x - 0.9 * u, top + 0.7 * u); c.lineTo(x + w / 2, top - g - 0.6 * u); c.lineTo(x + w + 0.9 * u, top + 0.7 * u); c.stroke();
    c.strokeStyle = '#eef4ff'; c.lineWidth = 1.5 * u;
    c.beginPath(); c.moveTo(x - 1 * u, top - 0.2 * u); c.lineTo(x + w / 2, top - g - 1.5 * u); c.lineTo(x + w + 1 * u, top - 0.2 * u); c.stroke();
    c.strokeStyle = 'rgba(160,180,230,0.9)'; c.lineWidth = 0.5 * u;
    c.beginPath(); c.moveTo(x + w / 2 + 0.3 * u, top - g - 0.7 * u); c.lineTo(x + w + 0.8 * u, top + 0.3 * u); c.stroke();
    // hoist beam
    c.fillStyle = '#231619'; c.fillRect(x + w / 2 - 0.25 * u, top - g - 0.4 * u, 0.5 * u, 2.2 * u);
    // loading hatch in the gable
    const hw = Math.max(1.6 * u, w * 0.22), hh = g * 0.42, hx = x + w / 2 - hw / 2, hy = top - g * 0.55;
    const lit = r() < 0.35;
    c.fillStyle = lit ? '#ffcf78' : mix(col, '#000000', 0.62);
    c.fillRect(hx, hy, hw, hh);
    if (lit) { glow(c, hx + hw / 2, hy + hh / 2, 5 * u, '#ffb85a', 0.3); L.lights.push({ x: hx + hw / 2, a: 0.5 }); }
    // windows
    const cols = w > 11.5 * u ? 3 : 2, rows = h > 21 * u ? 3 : 2;
    const ww = 1.7 * u, wh = 2.4 * u;
    for (let ry = 0; ry < rows; ry++) {
      for (let cx2 = 0; cx2 < cols; cx2++) {
        const wx = x + (w * (cx2 + 0.5)) / cols - ww / 2, wy = top + 2.6 * u + ry * ((h - 6 * u) / rows);
        const on = r() < 0.42;
        c.fillStyle = '#e8e2d4'; c.fillRect(wx - 0.3 * u, wy - 0.3 * u, ww + 0.6 * u, wh + 0.6 * u);
        c.fillStyle = on ? (r() < 0.5 ? '#ffd27a' : '#ffc062') : '#1a2142';
        c.fillRect(wx, wy, ww, wh);
        c.fillStyle = 'rgba(40,30,30,0.5)'; c.fillRect(wx + ww / 2 - 0.1 * u, wy, 0.2 * u, wh); c.fillRect(wx, wy + wh / 2 - 0.1 * u, ww, 0.2 * u);
        if (on) { glow(c, wx + ww / 2, wy + wh / 2, 4.5 * u, '#ffb85a', 0.28); L.lights.push({ x: wx + ww / 2, a: 0.42 }); }
      }
    }
  }

  function lampPost(c, x, g, u) {
    c.fillStyle = '#141826';
    c.fillRect(x - 0.35 * u, g - 15 * u, 0.7 * u, 15 * u);
    c.fillRect(x - 1.1 * u, g - 0.8 * u, 2.2 * u, 0.8 * u);
    poly(c, [x - 1.4 * u, g - 15 * u, x + 1.4 * u, g - 15 * u, x + 0.9 * u, g - 18.5 * u, x - 0.9 * u, g - 18.5 * u]);
    c.fillStyle = '#ffe2a0'; c.fill();
    poly(c, [x - 1.7 * u, g - 18.4 * u, x + 1.7 * u, g - 18.4 * u, x, g - 20.4 * u]); c.fillStyle = '#141826'; c.fill();
    c.strokeStyle = '#eef4ff'; c.lineWidth = 0.5 * u; c.beginPath(); c.moveTo(x - 1.6 * u, g - 18.7 * u); c.lineTo(x, g - 20.2 * u); c.lineTo(x + 1.2 * u, g - 19.2 * u); c.stroke();
    glow(c, x, g - 16.7 * u, 16 * u, '#ffc070', 0.35);
    c.save(); c.globalCompositeOperation = 'lighter';
    c.fillStyle = rad(c, x, g, 0, 13 * u, [[0, 'rgba(255,200,130,0.35)'], [1, 'rgba(255,200,130,0)']]);
    c.beginPath(); c.ellipse(x, g, 13 * u, 3.4 * u, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  function drawTown() {
    const c = cx.town;
    sizeCanvas(cv.town, W, H, dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const u = L.u, B = L.bank, r = rng(1991);
    L.lights = [];
    // far hills with Tyholt, near hills with scattered lights
    const far = hills(c, L.top + 46 * u, 15 * u, 1 / (70 * u), 1.3, '#22356f', '#0f1a48', 'rgba(190,210,255,0.25)');
    tyholt(c, L.tyholt, far(L.tyholt) + 1.5 * u, u);
    const near = hills(c, L.top + 58 * u, 7 * u, 1 / (38 * u), 4.1, '#1a2b62', '#0a1438', 'rgba(190,210,255,0.18)');
    for (let i = 0; i < Math.round(W / (9 * u)); i++) {
      const x = r() * W, y = near(x) + (1 + r() * 4) * u;
      if (r() < 0.5) spruce(c, x, y + 1.5 * u, (2.5 + r() * 2.5) * u, true);
      else { c.fillStyle = r() < 0.6 ? 'rgba(255,205,130,0.85)' : 'rgba(255,240,210,0.6)'; c.fillRect(x, y, 0.55 * u, 0.55 * u); glow(c, x, y, 2.2 * u, '#ffbe70', 0.18); }
    }
    // the cathedral, then the wharf houses in front along the river
    cathedral(c, L.cath, B, u);
    // trees and low houses to the right of the cathedral (wide screens)
    for (let x = L.cath + 80 * u; x < W + 8 * u; x += (7 + r() * 8) * u) spruce(c, x, B + 0.5 * u, (8 + r() * 7) * u, true);
    let x = -3 * u + r() * 2 * u;
    const end = L.cath - 23 * u;
    let k = Math.floor(r() * HOUSE.length);
    while (x < end - 6 * u) {
      const w = Math.min((8.5 + r() * 5) * u, end - x);
      const h = (15 + r() * 9) * u;
      k = (k + 1 + Math.floor(r() * 3)) % HOUSE.length;
      wharfHouse(c, x, w, h, HOUSE[k], B, u, r);
      x += w + (0.3 + r() * 0.5) * u;
    }
    spruce(c, end + 1.5 * u, B + 0.5 * u, 11 * u, true);
    // quay edge
    c.fillStyle = 'rgba(220,230,255,0.75)'; c.fillRect(0, B - 0.2 * u, W, 0.6 * u);
    // river with reflections
    const rTop = B + 0.4 * u, rBot = L.fg + 4 * u;
    c.fillStyle = lin(c, 0, rTop, 0, rBot, [[0, '#0e1a4a'], [1, '#050a24']]);
    c.fillRect(0, rTop, W, rBot - rTop);
    c.save();
    c.beginPath(); c.rect(0, rTop, W, rBot - rTop); c.clip();
    c.setTransform(1, 0, 0, 1, 0, 0);
    const sh = Math.round(60 * u * dpr), sy = Math.round(B * dpr) - sh;
    c.globalAlpha = 0.34;
    try { c.filter = `blur(${(1.2 * dpr).toFixed(1)}px)`; } catch (e) { /* ignore */ }
    c.translate(0, Math.round(rTop * dpr));
    c.scale(1, -0.62);
    c.drawImage(cv.town, 0, Math.max(0, sy), cv.town.width, sh, 0, -sh, cv.town.width, sh);
    c.restore();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.filter = 'none';
    // ripples and warm light streaks
    for (let y = rTop + 1; y < rBot; y += 1.6 + r() * 2.2) {
      c.fillStyle = `rgba(4,8,30,${(0.25 + r() * 0.25).toFixed(2)})`;
      const len = (8 + r() * 40) * u;
      c.fillRect(r() * W - len / 2, y, len, 0.6 + r() * 0.8);
    }
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const l of L.lights) {
      for (let y = rTop + 1 * u, i = 0; y < rBot - 2 * u; y += (1.1 + r() * 1.4) * u, i++) {
        const a = l.a * 0.5 * (1 - (y - rTop) / (rBot - rTop));
        if (a < 0.03) break;
        const len = (0.6 + r() * 1.8) * u;
        c.fillStyle = `rgba(255,190,110,${a.toFixed(2)})`;
        c.fillRect(l.x - len / 2 + (r() - 0.5) * u, y, len, Math.max(0.6, 0.35 * u));
      }
    }
    c.restore();
    // near snow bank
    const fy = (xx) => L.fg + 2.5 * u * Math.sin(xx / (36 * u) + 0.6) + 1.6 * u * Math.sin(xx / (13 * u) + 2.2);
    c.beginPath(); c.moveTo(-5, H + 5);
    for (let xx = -5; xx <= W + 5; xx += 5) c.lineTo(xx, fy(xx));
    c.lineTo(W + 5, H + 5); c.closePath();
    c.fillStyle = lin(c, 0, L.fg - 4 * u, 0, H, [[0, '#dbe5ff'], [0.35, '#a9b9e6'], [1, '#6274b4']]);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1;
    c.beginPath(); for (let xx = -5; xx <= W + 5; xx += 5) (xx === -5 ? c.moveTo : c.lineTo).call(c, xx, fy(xx)); c.stroke();
    for (let i = 0; i < W / 3; i++) { const xx = r() * W, yy = fy(xx) + r() * (H - fy(xx)); c.fillStyle = `rgba(255,255,255,${(0.2 + r() * 0.6).toFixed(2)})`; c.fillRect(xx, yy, 1, 1); }
    // lamp and trees on the near bank
    const lx = L.portrait ? W * 0.3 : Math.max(W * 0.38, L.cath - 34 * u);
    lampPost(c, lx, fy(lx) + 1.5 * u, u);
    for (const [fx, fh] of [[0.035, 26], [0.1, 17], [0.93, 15], [0.975, 24]]) spruce(c, W * fx, fy(W * fx) + 3 * u, fh * u, true);
  }

  // ---------- snow + twinkles (animated) ----------
  let flakes = [], sprite = null;
  function makeSprite() {
    sprite = document.createElement('canvas'); sprite.width = sprite.height = 32;
    const c = sprite.getContext('2d');
    c.fillStyle = rad(c, 16, 16, 0, 16, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(245,250,255,0.85)'], [1, 'rgba(235,245,255,0)']]);
    c.fillRect(0, 0, 32, 32);
  }
  function initFlakes() {
    const n = Math.max(50, Math.min(260, Math.round((W * H) / 6500)));
    const r = Math.random;
    flakes = [];
    for (let i = 0; i < n; i++) {
      const z = r(); // 0 far .. 1 near
      flakes.push({ x: r() * W, y: r() * H, z, s: 1.4 + z * z * 5.5, vy: 14 + z * 46 + r() * 10, ph: r() * 6.28, sw: 6 + z * 18, f: 0.4 + r() * 0.8, px: 0, a: 0.35 + z * 0.6 });
    }
  }
  const pointer = { x: -999, y: -999, vx: 0, vy: 0, on: false, t: 0 };
  function drawSnow(dt) {
    const c = cx.snow;
    c.setTransform(sdpr, 0, 0, sdpr, 0, 0);
    c.clearRect(0, 0, W, H);
    // twinkling stars
    for (const s of twinkles) {
      const a = 0.5 + 0.5 * Math.sin(t * s.f + s.p);
      if (a < 0.6) continue;
      c.fillStyle = `rgba(235,242,255,${((a - 0.6) * 1.6).toFixed(2)})`;
      c.fillRect(s.x - s.s * 1.6, s.y - 0.35, s.s * 3.2, 0.7);
      c.fillRect(s.x - 0.35, s.y - s.s * 1.6, 0.7, s.s * 3.2);
    }
    // Tyholt's red aircraft light
    if (L.redLight && Math.sin(t * 2.4) > 0.1) {
      const g = L.redLight;
      c.fillStyle = rad(c, g.x, g.y, 0, 5, [[0, 'rgba(255,70,70,0.95)'], [0.4, 'rgba(255,40,40,0.35)'], [1, 'rgba(255,40,40,0)']]);
      c.fillRect(g.x - 5, g.y - 5, 10, 10);
    }
    const wind = 8 * Math.sin(t * 0.13) + 4;
    const brush = pointer.on && t - pointer.t < 0.25;
    for (const f of flakes) {
      if (dt) {
        f.y += f.vy * dt;
        f.x += (wind * (0.4 + f.z) + Math.sin(t * f.f + f.ph) * f.sw * 0.6 + f.px) * dt;
        f.px *= Math.pow(0.12, dt);
        if (brush) {
          const dx = f.x - pointer.x, dy = f.y - pointer.y, d2 = dx * dx + dy * dy;
          if (d2 < 90 * 90) { const d = Math.sqrt(d2) || 1; const k = (1 - d / 90) * 380; f.px += (dx / d) * k * 0.5 + pointer.vx * 0.15; f.y += (dy / d) * k * dt * 0.6; }
        }
        if (f.y > H + 10) { f.y = -10; f.x = Math.random() * W; }
        if (f.x > W + 10) f.x = -10; else if (f.x < -10) f.x = W + 10;
      }
      c.globalAlpha = f.a;
      c.drawImage(sprite, f.x - f.s / 2, f.y - f.s / 2, f.s, f.s);
    }
    c.globalAlpha = 1;
  }

  // ---------- sparkles above everything (#fx) ----------
  const parts = [];
  const PAL = { gold: ['#fff4c8', '#ffd27a', '#ffb84a', '#ffffff'], ice: ['#ffffff', '#d8f0ff', '#a8e6ff', '#c8b8ff'], aurora: ['#a0ffd0', '#7af0ff', '#d0a8ff', '#ffffff'] };
  function spawn(x, y, n, pal, speed, opts = {}) {
    const cols = PAL[pal] || PAL.gold;
    for (let i = 0; i < n; i++) {
      const a = (opts.dir != null ? opts.dir + (Math.random() - 0.5) * (opts.spread || 1) : Math.random() * Math.PI * 2);
      const v = speed * (0.35 + Math.random() * 0.75);
      parts.push({
        x: x + (opts.w ? (Math.random() - 0.5) * opts.w : 0), y: y + (opts.h ? (Math.random() - 0.5) * opts.h : 0),
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: opts.g != null ? opts.g : 40,
        life: 0, max: (opts.life || 0.9) * (0.6 + Math.random() * 0.7), s: (opts.size || 3) * (0.5 + Math.random() * 0.9),
        col: cols[(Math.random() * cols.length) | 0], rot: Math.random() * 3, kind: opts.kind || (Math.random() < 0.7 ? 'star' : 'dot'),
      });
    }
    if (parts.length > 600) parts.splice(0, parts.length - 600);
  }
  S.sparkle = (x, y) => spawn(x, y, 12, 'ice', 90, { life: 0.8, size: 3.2, g: -10 });
  S.burst = (x, y, w, h) => {
    spawn(x, y, 46, 'gold', 260, { life: 1.1, size: 4.2, g: 90, w: w * 0.5, h: h * 0.5 });
    spawn(x, y, 18, 'aurora', 160, { life: 1.3, size: 3, g: 20, w: w * 0.6, h: h * 0.6 });
  };
  S.puff = (x, y, w) => spawn(x, y, 26, 'ice', 40, { life: 1.2, size: 2.6, g: 160, w, h: 4, dir: -Math.PI / 2, spread: 2.2, kind: 'dot' });
  S.frost = (x, y, w, h) => spawn(x, y, 16, 'ice', 50, { life: 0.9, size: 2.8, g: 30, w, h });

  function drawFx(dt) {
    const c = cx.fx;
    if (!parts.length && !drawFx.dirty) return;
    c.setTransform(sdpr, 0, 0, sdpr, 0, 0);
    c.clearRect(0, 0, W, H);
    drawFx.dirty = parts.length > 0;
    c.globalCompositeOperation = 'lighter';
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      p.vx *= Math.pow(0.35, dt); p.vy = p.vy * Math.pow(0.35, dt) + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 2;
      const k = 1 - p.life / p.max, a = Math.min(1, k * 1.6);
      c.globalAlpha = a;
      if (p.kind === 'dot') {
        c.drawImage(sprite, p.x - p.s, p.y - p.s, p.s * 2, p.s * 2);
      } else {
        const s = p.s * (0.6 + 0.4 * k);
        c.fillStyle = p.col;
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.beginPath();
        c.moveTo(0, -s * 2); c.lineTo(s * 0.32, -s * 0.32); c.lineTo(s * 2, 0); c.lineTo(s * 0.32, s * 0.32);
        c.lineTo(0, s * 2); c.lineTo(-s * 0.32, s * 0.32); c.lineTo(-s * 2, 0); c.lineTo(-s * 0.32, -s * 0.32); c.closePath();
        c.fill(); c.restore();
        c.globalAlpha = a * 0.5; c.drawImage(sprite, p.x - s * 1.6, p.y - s * 1.6, s * 3.2, s * 3.2);
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }

  // ---------- sizing + loop ----------
  function resize() {
    W = Math.max(1, window.innerWidth); H = Math.max(1, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (W * H * dpr * dpr > 6e6) dpr = Math.sqrt(6e6 / (W * H));
    sdpr = Math.min(dpr, 1.5);
    L = computeLayout();
    drawSky();
    drawTown();
    sizeCanvas(cv.snow, W, H, sdpr);
    sizeCanvas(cv.fx, W, H, sdpr);
    drawFx.dirty = true;
    initFlakes();
    drawAurora(t);
    drawSnow(0);
  }
  let rt = 0, lastW = 0, lastH = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      // ignore the small height changes of a mobile address bar showing/hiding
      if (window.innerWidth === lastW && Math.abs(window.innerHeight - lastH) < 90) return;
      lastW = window.innerWidth; lastH = window.innerHeight;
      resize();
    }, 140);
  });

  let last = 0, frame = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (document.hidden) { last = ts; return; }
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
    last = ts; t += dt; frame++;
    if (!reduce) {
      if (frame % 2 === 0) drawAurora(t);
      drawSnow(dt);
    }
    drawFx(dt);
  }

  // tap / drag on the sky: sparkles and brushing the snow
  function onSky(e) { return !(e.target.closest && e.target.closest('a, button, .door, .count')); }
  window.addEventListener('pointerdown', (e) => {
    if (!onSky(e)) return;
    pointer.on = true; pointer.x = e.clientX; pointer.y = e.clientY; pointer.vx = 0; pointer.t = t;
    S.sparkle(e.clientX, e.clientY);
    if (S.onSkyTap) S.onSkyTap(e.clientX / W, e.clientY / H);
  }, { passive: true });
  window.addEventListener('pointermove', (e) => {
    if (!pointer.on && e.pointerType !== 'mouse') return;
    pointer.vx = e.clientX - pointer.x; pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = t;
    pointer.on = true;
    if (e.buttons && Math.random() < 0.3 && onSky(e)) spawn(e.clientX, e.clientY, 2, 'ice', 40, { life: 0.6, size: 2.4, g: -10 });
  }, { passive: true });
  const off = () => { if (pointer.on) pointer.t = t - 0.1; };
  window.addEventListener('pointerup', off, { passive: true });
  window.addEventListener('pointercancel', off, { passive: true });

  makeSprite();
  initAurora();
  lastW = window.innerWidth; lastH = window.innerHeight;
  resize();
  S.layout = () => L;
  requestAnimationFrame(loop);
})();
