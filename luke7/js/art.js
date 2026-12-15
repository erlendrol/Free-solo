'use strict';
/* ART — everything drawn in code: the four sides (an elf with a long cap and a big beard, a troll with a nose
   like a potato and a tail, a snowman of three balls with a top hat, a gingerbread figure with icing), the
   practice target, what they throw, the presents on parachutes, and the markers left where someone fainted.
   Characters are drawn in world units (26 tall) at the feet, facing right; the view mirrors and scales them. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;
  const A = (G.art = {});
  const ell = (c, x, y, rx, ry, rot) => { c.beginPath(); c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, TAU); };
  const circ = (c, x, y, r) => { c.beginPath(); c.arc(x, y, Math.max(0.01, r), 0, TAU); };
  const line = (c, pts, w, col) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
  A.ell = ell; A.circ = circ;
  const OUT = 'rgba(10,14,30,0.85)';

  // limbs: an arm from the shoulder at an angle, with a mitten
  function arm(c, sx, sy, ang, len, sleeve, mitt, w) {
    const ex = sx + Math.cos(ang) * len, ey = sy + Math.sin(ang) * len;
    line(c, [[sx, sy], [ex, ey]], w + 1.1, OUT);
    line(c, [[sx, sy], [ex, ey]], w, sleeve);
    circ(c, ex, ey, w * 0.62 + 0.5); c.fillStyle = OUT; c.fill();
    circ(c, ex, ey, w * 0.62); c.fillStyle = mitt; c.fill();
    return [ex, ey];
  }
  function leg(c, hx, hy, fx, fy, w, col, boot) {
    line(c, [[hx, hy], [fx, fy - 1]], w + 1.1, OUT);
    line(c, [[hx, hy], [fx, fy - 1]], w, col);
    ell(c, fx + 1, fy - 0.9, 2.4, 1.4); c.fillStyle = OUT; c.fill();
    ell(c, fx + 1, fy - 1, 2.0, 1.1); c.fillStyle = boot; c.fill();
  }
  function eyes(c, x, y, gap, r, blink, look) {
    c.fillStyle = '#10131c';
    for (const dx of [-gap / 2, gap / 2]) {
      if (blink) { c.fillRect(x + dx - r, y - 0.25, r * 2, 0.5); continue; }
      circ(c, x + dx + (look || 0) * 0.4, y, r); c.fill();
    }
    if (!blink) { c.fillStyle = 'rgba(255,255,255,0.9)'; for (const dx of [-gap / 2, gap / 2]) { circ(c, x + dx + 0.25 + (look || 0) * 0.4, y - 0.3, r * 0.38); c.fill(); } }
  }
  // the arm's angle: aiming (a world angle, mirrored into the figure's frame), throwing, walking, idle
  function armAngle(o, idle) {
    if (o.aim != null) { let a = o.aim; if (o.face < 0) a = Math.PI - a; return a; }
    if (o.throwT) { const k = G.clamp(o.throwT / 0.25, 0, 1); return G.lerp(-2.6, 0.3, k * k * (3 - 2 * k)); }
    if (o.celebrate) return -1.6 + Math.sin(o.t * 12) * 0.35;
    return idle;
  }
  // pose: { t, face, walk (phase), air, hurt, throwT, aim, blink, celebrate, color: {c, d, l} }
  A.drawChar = function (c, fac, o) {
    c.save();
    c.scale(o.face < 0 ? -1 : 1, 1);
    if (o.hurt > 0) c.translate(Math.sin(o.t * 60) * 0.7, 0);
    const f = A['ch_' + fac] || A.ch_nisse;
    f(c, o);
    c.restore();
  };
  // walk cycle helpers
  const stride = (o) => (o.air ? 0.6 : Math.sin(o.walk * 0.55) * (o.moving ? 1 : 0));
  const bob = (o) => (o.moving && !o.air ? Math.abs(Math.sin(o.walk * 0.55)) * 0.9 : Math.sin(o.t * 2.2) * 0.25);

  A.ch_nisse = function (c, o) {
    const s = stride(o), b = bob(o), col = o.color;
    // legs
    leg(c, -1.8, -8 - b, -1.8 - s * 3, 0, 2.6, '#3b4150', '#2a1a12');
    leg(c, 1.8, -8 - b, 1.8 + s * 3, 0, 2.6, '#454c5e', '#2a1a12');
    // back arm
    arm(c, -2, -15 - b, o.air ? -2.3 : 1.9 + s * 0.4, 6.5, col.d, '#e8e4dc', 2.3);
    // body: a woollen tunic with a belt
    ell(c, 0, -11.5 - b, 5.6, 6.2); c.fillStyle = OUT; c.fill();
    ell(c, 0, -11.5 - b, 5.0, 5.6); c.fillStyle = col.d; c.fill();
    c.fillStyle = 'rgba(255,255,255,0.12)'; ell(c, -1.4, -13.5 - b, 2.4, 2.8); c.fill();
    c.fillStyle = '#1c1410'; c.fillRect(-5, -9.6 - b, 10, 1.5); c.fillStyle = '#d8b04a'; c.fillRect(-0.9, -9.8 - b, 1.8, 1.9);
    // head and the beard
    const hy = -20 - b;
    circ(c, 0.4, hy, 4.7); c.fillStyle = OUT; c.fill();
    circ(c, 0.4, hy, 4.2); c.fillStyle = '#f2c6a2'; c.fill();
    c.beginPath(); c.moveTo(-3.2, hy + 0.5); c.quadraticCurveTo(-3.6, hy + 7.5, 1.2, hy + 8.2); c.quadraticCurveTo(5.4, hy + 6.8, 4.6, hy + 0.4); c.quadraticCurveTo(1, hy + 2.4, -3.2, hy + 0.5);
    c.fillStyle = '#f4f2ee'; c.fill(); c.lineWidth = 0.5; c.strokeStyle = 'rgba(120,120,140,0.6)'; c.stroke();
    eyes(c, 1.7, hy - 0.6, 2.6, 0.62, o.blink, 0.6);
    circ(c, 3.6, hy + 1.0, 1.25); c.fillStyle = '#e07a6a'; c.fill();
    c.fillStyle = '#ffffff'; c.fillRect(0.2, hy - 2.4, 1.7, 0.6); c.fillRect(2.4, hy - 2.4, 1.7, 0.6);
    // the cap: long and floppy, falling backwards, with a white pompom
    const sway = Math.sin(o.t * 3) * 0.6 + (o.moving ? s * 0.8 : 0) + (o.air ? -1.5 : 0);
    c.beginPath(); c.moveTo(-4.6, hy - 1.2); c.quadraticCurveTo(-2, hy - 8.5, 3, hy - 4.6 + 0.3); c.quadraticCurveTo(-1.5, hy - 9.5, -8.5 + sway, hy - 3.5);
    c.quadraticCurveTo(-6, hy - 2, -4.6, hy - 1.2); c.fillStyle = OUT; c.lineWidth = 1.1; c.strokeStyle = OUT; c.stroke(); c.fillStyle = col.c; c.fill();
    c.fillStyle = '#f4f2ee'; c.beginPath(); c.moveTo(-4.9, hy - 0.8); c.quadraticCurveTo(-0.5, hy - 3.8, 4.4, hy - 3.3); c.lineTo(4.2, hy - 2.1); c.quadraticCurveTo(-0.5, hy - 2.5, -4.6, hy + 0.4); c.closePath(); c.fill();
    circ(c, -8.8 + sway, hy - 3.2, 1.7); c.fillStyle = OUT; c.fill(); circ(c, -8.8 + sway, hy - 3.2, 1.35); c.fillStyle = '#ffffff'; c.fill();
    // front arm
    arm(c, 1.6, -15 - b, armAngle(o, 1.3 - s * 0.4), 6.8, col.d, '#e8e4dc', 2.4);
  };
  A.ch_troll = function (c, o) {
    const s = stride(o), b = bob(o), col = o.color;
    // the tail
    const tw = Math.sin(o.t * 4) * 0.8;
    line(c, [[-4.5, -7 - b], [-8.5, -6 + tw], [-10, -9 + tw]], 1.9, OUT); line(c, [[-4.5, -7 - b], [-8.5, -6 + tw], [-10, -9 + tw]], 1.2, '#55603f');
    ell(c, -10.4, -9.8 + tw, 1.9, 1.5); c.fillStyle = '#3a3222'; c.fill();
    leg(c, -2.2, -7 - b, -2.4 - s * 2.6, 0, 3.4, '#5a6448', '#3a3222');
    leg(c, 2.2, -7 - b, 2.4 + s * 2.6, 0, 3.4, '#626d4e', '#3a3222');
    arm(c, -2.8, -14 - b, o.air ? -2.2 : 1.8 + s * 0.4, 8, '#5a6448', '#4f5a3e', 3);
    // a big furry body, hunched
    ell(c, 0, -11 - b, 7.4, 7.6); c.fillStyle = OUT; c.fill();
    ell(c, 0, -11 - b, 6.8, 7.0); c.fillStyle = '#6a7752'; c.fill();
    c.fillStyle = 'rgba(30,40,20,0.35)'; for (let i = 0; i < 5; i++) { ell(c, -4 + i * 2, -6 - b - (i % 2) * 2, 1.2, 2); c.fill(); }
    // the scarf in the team colour
    c.fillStyle = col.c; ell(c, 1, -16.5 - b, 5.6, 1.9); c.fill();
    c.fillRect(-3.4, -16.5 - b, 2.4, 6.5); c.fillStyle = col.d; c.fillRect(-3.4, -12.6 - b, 2.4, 1);
    // the head with the nose, the ears and a tuft of hair
    const hy = -21 - b;
    ell(c, 0.5, hy, 5.2, 4.6); c.fillStyle = OUT; c.fill();
    ell(c, 0.5, hy, 4.7, 4.1); c.fillStyle = '#7d8a62'; c.fill();
    ell(c, -3.8, hy - 1, 1.8, 1.2, -0.5); c.fillStyle = '#6d7a54'; c.fill();
    c.strokeStyle = '#3a3222'; c.lineWidth = 1; for (let i = 0; i < 4; i++) line(c, [[-1 + i * 0.9, hy - 4], [-1.5 + i * 1.2, hy - 7.5 + (i % 2)]], 0.9, '#3a3222');
    eyes(c, 1.6, hy - 1.2, 2.4, 0.55, o.blink, 0.5);
    ell(c, 5.2, hy + 1.2, 3.0, 2.3, 0.3); c.fillStyle = OUT; c.fill(); ell(c, 5.2, hy + 1.2, 2.6, 1.95, 0.3); c.fillStyle = '#a8916a'; c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)'; ell(c, 4.6, hy + 0.3, 0.9, 0.6); c.fill();
    line(c, [[0.8, hy + 2.8], [3.0, hy + 3.1]], 0.6, '#2a2418');
    arm(c, 2.2, -14 - b, armAngle(o, 1.25 - s * 0.4), 8.2, '#6a7752', '#55603f', 3.1);
  };
  A.ch_snomann = function (c, o) {
    const hop = o.moving && !o.air ? Math.abs(Math.sin(o.walk * 0.45)) * 2.2 : 0, b = hop + Math.sin(o.t * 2) * 0.2, col = o.color;
    const ball = (y, r) => { circ(c, 0, y, r + 0.55); c.fillStyle = OUT; c.fill(); const g = c.createRadialGradient(-r * 0.35, y - r * 0.35, r * 0.1, 0, y, r); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c4d4ec'); circ(c, 0, y, r); c.fillStyle = g; c.fill(); };
    ball(-5 - b, 5.6);
    arm(c, -2, -13.5 - b, o.air ? -2.4 : 2.4, 7, '#6b4a2c', '#6b4a2c', 0.9);
    ball(-13 - b, 4.4);
    // buttons of coal
    c.fillStyle = '#1a1a22'; for (const y of [-14.5, -12, -9.4]) { circ(c, 1.4, y - b, 0.65); c.fill(); }
    ball(-20.2 - b, 3.6);
    // the scarf
    c.fillStyle = col.c; ell(c, 0, -16.8 - b, 4.2, 1.4); c.fill(); c.fillRect(-3, -16.8 - b, 2, 5.2); c.fillStyle = col.d; c.fillRect(-3, -13.4 - b, 2, 0.8);
    const hy = -20.2 - b;
    eyes(c, 1.2, hy - 0.8, 2.3, 0.6, o.blink, 0.4);
    // the carrot
    c.beginPath(); c.moveTo(2.6, hy + 0.3); c.lineTo(7.4, hy + 1.1); c.lineTo(2.6, hy + 1.6); c.closePath(); c.fillStyle = '#ef7d1e'; c.fill();
    c.fillStyle = '#1a1a22'; for (let i = 0; i < 5; i++) { circ(c, -1.2 + i * 0.75, hy + 2.2 + Math.sin(i / 4 * Math.PI) * 0.6, 0.32); c.fill(); }
    // the top hat with a band in the team colour
    c.fillStyle = OUT; c.fillRect(-4.4, hy - 3.6, 8.8, 1.6); c.fillRect(-3, hy - 9.6, 6, 6.4);
    c.fillStyle = '#1c1d26'; c.fillRect(-4, hy - 3.4, 8, 1.2); c.fillRect(-2.6, hy - 9.2, 5.2, 5.8);
    c.fillStyle = col.c; c.fillRect(-2.6, hy - 5.2, 5.2, 1.3);
    arm(c, 1.8, -13.5 - b, armAngle(o, -0.4), 7.2, '#6b4a2c', '#6b4a2c', 0.9);
  };
  A.ch_pepper = function (c, o) {
    const s = stride(o), b = bob(o), col = o.color;
    const dough = '#b8692c', icing = '#fff8ee';
    const limb = (x0, y0, x1, y1, w) => { line(c, [[x0, y0], [x1, y1]], w + 1.1, OUT); line(c, [[x0, y0], [x1, y1]], w, dough); };
    limb(-2, -8 - b, -2.5 - s * 3, -1.2, 3.4); limb(2, -8 - b, 2.5 + s * 3, -1.2, 3.4);
    // icing zigzags on the feet
    for (const fx of [-2.5 - s * 3, 2.5 + s * 3]) line(c, [[fx - 1.4, -2.2], [fx - 0.5, -1.4], [fx + 0.5, -2.2], [fx + 1.4, -1.4]], 0.55, icing);
    const ab = armAngle(o, 0.9 - s * 0.3);
    const back = o.air ? -2.3 : 2.4 + s * 0.3;
    limb(-3, -15 - b, -3 + Math.cos(back) * 6, -15 - b + Math.sin(back) * 6, 3.2);
    ell(c, 0, -11.5 - b, 5.2, 5.8); c.fillStyle = OUT; c.fill();
    ell(c, 0, -11.5 - b, 4.6, 5.2); c.fillStyle = dough; c.fill();
    // buttons (sweets in the team colour) and a bow tie
    for (const y of [-13, -10.5, -8]) { circ(c, 0.5, y - b, 0.95); c.fillStyle = col.c; c.fill(); c.fillStyle = 'rgba(255,255,255,0.6)'; circ(c, 0.2, y - b - 0.3, 0.3); c.fill(); }
    c.fillStyle = col.c; c.beginPath(); c.moveTo(0.5, -16 - b); c.lineTo(-1.8, -17.2 - b); c.lineTo(-1.8, -14.8 - b); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(0.5, -16 - b); c.lineTo(2.8, -17.2 - b); c.lineTo(2.8, -14.8 - b); c.closePath(); c.fill();
    const hy = -20.5 - b;
    circ(c, 0.3, hy, 4.9); c.fillStyle = OUT; c.fill();
    circ(c, 0.3, hy, 4.4); c.fillStyle = dough; c.fill();
    c.fillStyle = 'rgba(255,255,255,0.12)'; circ(c, -1, hy - 1.6, 2); c.fill();
    // icing face
    c.fillStyle = icing; circ(c, -0.2, hy - 1.1, 0.95); c.fill(); circ(c, 2.4, hy - 1.1, 0.95); c.fill();
    if (!o.blink) { c.fillStyle = '#2a160a'; circ(c, 0.05, hy - 1.0, 0.45); c.fill(); circ(c, 2.65, hy - 1.0, 0.45); c.fill(); }
    c.beginPath(); c.arc(1.2, hy + 0.9, 2.1, 0.25, Math.PI - 0.25); c.lineWidth = 0.6; c.strokeStyle = icing; c.stroke();
    c.beginPath(); c.arc(0.3, hy, 3.6, -2.6, -0.6); c.lineWidth = 0.5; c.strokeStyle = 'rgba(255,248,238,0.8)'; c.setLineDash([0.9, 0.9]); c.stroke(); c.setLineDash([]);
    const ex = 3 + Math.cos(ab) * 6.2, ey = -15 - b + Math.sin(ab) * 6.2;
    limb(3, -15 - b, ex, ey, 3.2);
    line(c, [[ex - Math.cos(ab) * 1.6 - 0.8, ey - Math.sin(ab) * 1.6 - 0.8], [ex - Math.cos(ab) * 1.6 + 0.8, ey - Math.sin(ab) * 1.6 + 0.8]], 0.5, icing);
  };
  A.ch_dummy = function (c, o) {
    c.fillStyle = OUT; c.fillRect(-1.3, -14, 2.6, 14.5); c.fillStyle = '#8a5a32'; c.fillRect(-0.8, -14, 1.6, 14);
    c.fillStyle = '#6b4424'; c.fillRect(-4, -1.5, 8, 1.5);
    const wob = Math.sin(o.t * 2 + o.seed) * 0.15;
    c.save(); c.translate(0, -18); c.rotate(wob);
    for (const [r, col] of [[7.2, OUT], [6.6, '#f4f0e8'], [5.2, '#d8282e'], [3.6, '#f4f0e8'], [2.0, '#d8282e']]) { circ(c, 0, 0, r); c.fillStyle = col; c.fill(); }
    c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(0, -6.6, 5, 1.2, 0, Math.PI, TAU); c.fill();
    c.restore();
  };
  // what is left where someone fainted
  A.drawMarker = function (c, fac, o) {
    c.save();
    c.scale(o.face < 0 ? -1 : 1, 1);
    const col = o.color, k = G.clamp(o.ko, 0, 1);
    switch (fac) {
      case 'troll':
        // trolls turn to stone, as they do
        c.globalAlpha = 1;
        c.translate(0, k * 2); c.rotate(-k * 0.2);
        c.filter = 'none';
        A.stoneTroll(c, k);
        break;
      case 'snomann':
        for (const [x, y, r] of [[-4, -3.5, 3.6], [2.5, -2.8, 2.9], [6.5, -2.2, 2.2]]) { circ(c, x, y, r + 0.5); c.fillStyle = OUT; c.fill(); circ(c, x, y, r); c.fillStyle = '#dbe6f6'; c.fill(); }
        c.fillStyle = '#1c1d26'; c.save(); c.translate(-6, -8); c.rotate(-0.5); c.fillRect(-3, 0, 6, 1.2); c.fillRect(-2, -4.4, 4, 4.6); c.fillStyle = col.c; c.fillRect(-2, -1.4, 4, 1); c.restore();
        c.beginPath(); c.moveTo(6, -3); c.lineTo(9.6, -2.2); c.lineTo(6, -1.6); c.fillStyle = '#ef7d1e'; c.fill();
        break;
      case 'pepper':
        c.fillStyle = OUT; c.beginPath(); c.moveTo(-7, 0); c.lineTo(-6, -5); c.lineTo(-1, -6); c.lineTo(0.5, -2); c.lineTo(-1, 0); c.fill();
        c.fillStyle = '#b8692c'; c.beginPath(); c.moveTo(-6.5, -0.5); c.lineTo(-5.6, -4.5); c.lineTo(-1.3, -5.4); c.lineTo(0, -2); c.lineTo(-1.4, -0.5); c.fill();
        c.fillStyle = OUT; ell(c, 4, -2.8, 4.2, 3); c.fill(); c.fillStyle = '#b8692c'; ell(c, 4, -2.8, 3.7, 2.5); c.fill();
        c.fillStyle = '#fff8ee'; circ(c, 3, -3.5, 0.6); c.fill(); circ(c, 5, -3.5, 0.6); c.fill();
        c.fillStyle = '#8a4a1c'; for (let i = 0; i < 6; i++) { circ(c, -8 + i * 3.1, -0.4, 0.5); c.fill(); }
        break;
      case 'dummy':
        c.fillStyle = '#8a5a32'; c.fillRect(-1, -6, 2, 6); c.save(); c.translate(3, -2); c.rotate(1.2);
        for (const [r, cc] of [[5, OUT], [4.5, '#f4f0e8'], [3, '#d8282e']]) { circ(c, 0, 0, r); c.fillStyle = cc; c.fill(); }
        c.restore();
        break;
      default:
        // a little mound of snow with the cap on top
        c.beginPath(); c.moveTo(-8, 0); c.quadraticCurveTo(-6, -6, 0, -6.4); c.quadraticCurveTo(6, -6, 8, 0); c.closePath();
        c.fillStyle = OUT; c.fill(); c.fillStyle = '#eef4fd'; c.beginPath(); c.moveTo(-7.4, 0); c.quadraticCurveTo(-5.6, -5.4, 0, -5.8); c.quadraticCurveTo(5.6, -5.4, 7.4, 0); c.fill();
        c.beginPath(); c.moveTo(-3.5, -5.4); c.quadraticCurveTo(0, -11, 3.2, -5.6); c.quadraticCurveTo(6, -6, 7.5, -3.5); c.quadraticCurveTo(4, -4.2, 3.2, -5.6); c.closePath(); c.fillStyle = col.c; c.fill();
        c.fillStyle = '#ffffff'; c.fillRect(-3.6, -6.2, 7, 1.2); circ(c, 7.8, -3.3, 1.2); c.fill();
    }
    c.restore();
  };
  A.stoneTroll = function (c) {
    const st = '#7b8090', dk = '#5a5f6e';
    ell(c, 0, -9, 7.6, 7.8); c.fillStyle = OUT; c.fill(); ell(c, 0, -9, 7.0, 7.2); c.fillStyle = st; c.fill();
    ell(c, 0.5, -18.5, 5.2, 4.6); c.fillStyle = OUT; c.fill(); ell(c, 0.5, -18.5, 4.7, 4.1); c.fillStyle = st; c.fill();
    ell(c, 5.2, -17.3, 3.0, 2.3, 0.3); c.fillStyle = OUT; c.fill(); ell(c, 5.2, -17.3, 2.6, 1.9, 0.3); c.fillStyle = '#8a8f9e'; c.fill();
    c.fillStyle = dk; for (let i = 0; i < 7; i++) { ell(c, -4 + (i * 2.3) % 8, -14 + (i * 3.7) % 12, 1.4, 0.8); c.fill(); }
    c.fillStyle = 'rgba(160,200,140,0.6)'; ell(c, -2, -26 + 4.5, 3, 1); c.fill();
    c.fillStyle = '#3d4050'; c.fillRect(0.6, -19.8, 1.4, 0.5); c.fillRect(2.8, -19.8, 1.4, 0.5);
  };

  // ---------- what they throw (world units; also used as icons) ----------
  A.drawProj = function (c, k, o) {
    o = o || {};
    const t = o.t || 0;
    switch (k) {
      case 'snowball': case 'shard': {
        if (k === 'shard') { c.save(); c.rotate(t * 20); c.beginPath(); c.moveTo(-2, 1.5); c.lineTo(0, -2.4); c.lineTo(2, 1.2); c.closePath(); c.fillStyle = 'rgba(255,80,90,0.95)'; c.fill(); c.strokeStyle = '#ffe8a0'; c.lineWidth = 0.5; c.stroke(); c.restore(); break; }
        circ(c, 0, 0, 3.6); c.fillStyle = OUT; c.fill();
        const g = c.createRadialGradient(-1.2, -1.2, 0.3, 0, 0, 3.2); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#bcd0ee');
        circ(c, 0, 0, 3.1); c.fillStyle = g; c.fill();
        break;
      }
      case 'iceball': {
        circ(c, 0, 0, 3.6); c.fillStyle = OUT; c.fill();
        const g = c.createRadialGradient(-1.2, -1.2, 0.3, 0, 0, 3.2); g.addColorStop(0, '#eaffff'); g.addColorStop(0.5, '#8fd6f4'); g.addColorStop(1, '#3a8cc4');
        circ(c, 0, 0, 3.1); c.fillStyle = g; c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(-1.5, 1.6); c.lineTo(0.4, -0.4); c.lineTo(1.8, 1.0); c.stroke();
        break;
      }
      case 'cone': {
        c.save(); c.rotate(o.rot || t * 6);
        ell(c, 0, 0, 2.9, 4.6); c.fillStyle = OUT; c.fill();
        ell(c, 0, 0, 2.4, 4.1); c.fillStyle = '#7a4a24'; c.fill();
        c.fillStyle = '#a8703a'; for (let r = -3; r <= 3; r += 1.5) for (const dx of [-1, 1]) { ell(c, dx * 1.0, r, 1.0, 0.7, dx * 0.4); c.fill(); }
        c.fillStyle = '#4a2a14'; c.fillRect(-0.4, -5.6, 0.8, 1.4);
        c.restore();
        break;
      }
      case 'rocket': {
        c.save(); c.rotate(o.rot || 0);
        c.fillStyle = '#6b4a2c'; c.fillRect(-9, -0.35, 6, 0.7);
        c.fillStyle = OUT; c.fillRect(-3.6, -1.9, 6.6, 3.8);
        c.fillStyle = '#d8282e'; c.fillRect(-3.2, -1.5, 6, 3); c.fillStyle = '#ffd54a'; c.fillRect(-1.6, -1.5, 1.2, 3);
        c.beginPath(); c.moveTo(2.8, -1.9); c.lineTo(5.8, 0); c.lineTo(2.8, 1.9); c.closePath(); c.fillStyle = '#2e3a8a'; c.fill();
        c.restore();
        break;
      }
      case 'bauble': {
        circ(c, 0, 0, 4.1); c.fillStyle = OUT; c.fill();
        const g = c.createRadialGradient(-1.4, -1.4, 0.3, 0, 0, 3.8); g.addColorStop(0, '#ffd0d0'); g.addColorStop(0.4, '#e2262e'); g.addColorStop(1, '#7a0e14');
        circ(c, 0, 0, 3.6); c.fillStyle = g; c.fill();
        c.fillStyle = '#e2b84a'; c.fillRect(-1.2, -5, 2.4, 1.6); c.strokeStyle = '#e2b84a'; c.lineWidth = 0.5; c.beginPath(); c.arc(0, -5.6, 0.9, 0, TAU); c.stroke();
        c.strokeStyle = 'rgba(255,230,150,0.7)'; c.lineWidth = 0.5; c.beginPath(); c.arc(0, 0, 2.6, 0.4, 2.6); c.stroke();
        break;
      }
      case 'avalanche': {
        const R = o.R || 7;
        c.save(); c.rotate(o.rot || 0);
        circ(c, 0, 0, R + 0.8); c.fillStyle = OUT; c.fill();
        const g = c.createRadialGradient(-R * 0.4, -R * 0.4, R * 0.1, 0, 0, R); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#b6c8e6');
        circ(c, 0, 0, R); c.fillStyle = g; c.fill();
        c.fillStyle = 'rgba(150,170,205,0.6)'; for (let i = 0; i < 5; i++) { const a = i * 1.3; circ(c, Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, R * 0.16); c.fill(); }
        c.restore();
        break;
      }
      case 'wall': {
        // a bucket of snow
        c.beginPath(); c.moveTo(-3.6, -2.6); c.lineTo(3.6, -2.6); c.lineTo(2.7, 3.4); c.lineTo(-2.7, 3.4); c.closePath(); c.fillStyle = OUT; c.fill();
        c.beginPath(); c.moveTo(-3.1, -2.2); c.lineTo(3.1, -2.2); c.lineTo(2.3, 3.0); c.lineTo(-2.3, 3.0); c.closePath(); c.fillStyle = '#8a5a32'; c.fill();
        c.fillStyle = '#5a3a20'; c.fillRect(-2.9, -0.4, 5.8, 0.6); c.fillRect(-2.5, 1.6, 5, 0.6);
        c.fillStyle = '#f4f8ff'; c.beginPath(); c.ellipse(0, -2.6, 3.6, 1.8, 0, Math.PI, TAU); c.fill();
        c.strokeStyle = '#2a2a30'; c.lineWidth = 0.4; c.beginPath(); c.arc(0, -2.4, 3.6, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
        break;
      }
      case 'gold': {
        circ(c, 0, 0, 4.2); c.fillStyle = OUT; c.fill();
        const g = c.createRadialGradient(-1.4, -1.4, 0.3, 0, 0, 3.9); g.addColorStop(0, '#fffbe0'); g.addColorStop(0.45, '#ffd34a'); g.addColorStop(1, '#a8740e');
        circ(c, 0, 0, 3.7); c.fillStyle = g; c.fill();
        c.fillStyle = 'rgba(255,255,255,0.9)'; G.starPath(c, 1.6, -1.8, 1.4, 0.5, 4, t * 3); c.fill();
        break;
      }
      default: break;
    }
  };
  // a weapon as an icon in a box of size s (CSS px), cached
  const iconCache = new Map();
  A.weaponIcon = function (c, id, x, y, s, dim) {
    const k = G.rs, key = id + '|' + Math.round(s * k) + '|' + (dim ? 1 : 0);
    let e = iconCache.get(key);
    if (!e) {
      const px = Math.ceil(s * k);
      const [cv, x2] = G.makeCanvas(px, px);
      x2.translate(px / 2, px / 2);
      const sc = (px / 13) * (id === 'avalanche' ? 0.85 : id === 'rocket' ? 0.82 : 1);
      x2.scale(sc, sc);
      if (id === 'rocket') x2.rotate(-0.7);
      if (dim) x2.globalAlpha = 0.35;
      A.drawProj(x2, id, { R: 5.4, rot: 0, t: 0.4 });
      e = cv; iconCache.set(key, e);
      if (iconCache.size > 80) iconCache.delete(iconCache.keys().next().value);
    }
    c.drawImage(e, x - s / 2, y - s / 2, s, s);
  };
  // a present (box 12 wide, 10 high, standing at the feet), on a parachute while it falls
  A.drawCrate = function (c, k, t) {
    if (k.para) {
      const sw = Math.sin(t * 2 + k.x) * 0.12;
      c.save(); c.rotate(sw);
      c.strokeStyle = 'rgba(230,235,245,0.8)'; c.lineWidth = 0.4;
      for (const dx of [-9, -3, 3, 9]) { c.beginPath(); c.moveTo(dx * 0.6, -10); c.lineTo(dx, -26); c.stroke(); }
      for (let i = 0; i < 6; i++) {
        c.beginPath(); c.moveTo(-11 + i * (22 / 6), -26); c.quadraticCurveTo(-11 + (i + 0.5) * (22 / 6), -34 + Math.abs(i - 2.5) * 1.6, -11 + (i + 1) * (22 / 6), -26);
        c.lineTo(0, -26); c.closePath(); c.fillStyle = i % 2 ? '#f4f0ea' : '#d8282e'; c.fill();
      }
      c.restore();
    }
    const heal = k.kind === 'heal';
    c.fillStyle = OUT; c.fillRect(-6.6, -10.6, 13.2, 11.2);
    c.fillStyle = heal ? '#2f8a4a' : '#c8202a'; c.fillRect(-6, -10, 12, 10);
    c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(-6, -10, 12, 3);
    c.fillStyle = heal ? '#f4f0ea' : '#f2c34a'; c.fillRect(-1, -10, 2, 10); c.fillRect(-6, -6, 12, 2);
    c.beginPath(); c.ellipse(-2.2, -11.2, 2.2, 1.2, -0.5, 0, TAU); c.ellipse(2.2, -11.2, 2.2, 1.2, 0.5, 0, TAU); c.fill();
  };
})();
