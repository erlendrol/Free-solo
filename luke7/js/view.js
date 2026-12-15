'use strict';
/* VIEW — the battle on screen: the camera (whole field in view when it fits, else following the action; one finger
   pans when it is not your turn, two fingers pan and pinch-zoom), the backdrop, the terrain picture (only the
   chunks that changed are copied), the lamps, windows, flags and stars that belong to the field, the fighters, what
   is flying, the presents, the water, the falling snow that shows the wind, and the name tags. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;
  const HH = G.CHH;

  function View(b) {
    this.b = b; this.T = b.T;
    this.T.enableGfx();
    const [tc, tx] = G.makeCanvas(this.T.w, this.T.h);
    this.tc = tc; this.tx = tx;
    this.flush(true);
    this.cam = { x: this.T.w / 2, y: 500, z: 1 };
    this.tgt = { x: this.T.w / 2, y: 500, z: 1, k: 3 };
    this.free = 0; this.userZ = null; this.padB = 0;
    this.t = 0;
    this.flakes = [];
    this.smokeT = 0;
    this.resize();
    this.snapToTarget();
  }
  G.View = View;
  const V = View.prototype;

  V.flush = function (all) {
    const T = this.T;
    if (all) { T.pd.fill(0); this.tx.putImageData(T.image, 0, 0); T.paintRect(0, 0, T.w, T.h); this.tx.putImageData(T.image, 0, 0); return; }
    const rects = T.paintDirty();
    for (const r of rects) this.tx.putImageData(T.image, 0, 0, r[0], r[1], r[2], r[3]);
  };
  // ---------- camera ----------
  V.fitZ = function () {
    const T = this.T, top = this.b.map.top;
    return Math.min(G.W / (T.w + 30), G.H / (T.water + 36 - top));
  };
  V.baseZ = function () {
    const zf = this.fitZ();
    const minChar = G.portrait ? 33 : 30;
    return G.clamp(Math.max(zf, minChar / HH), zf, 2.4);
  };
  V.resize = function () {
    G.sky.build(this.b.map.theme, this.b.seed);
    this.zf = this.fitZ();
    if (this.userZ) this.userZ = G.clamp(this.userZ, this.zf * 0.95, 2.6);
    this.tgt.z = this.userZ || this.baseZ();
    // the snowfall in front, in screen space
    const n = Math.round(((G.W * G.H) / 9000) * G.q().snow);
    this.flakes = [];
    for (let i = 0; i < n; i++) this.flakes.push({ x: Math.random() * G.W, y: Math.random() * G.H, s: 0.6 + Math.random() * 1.8, v: 18 + Math.random() * 30, ph: Math.random() * TAU });
  };
  V.clampCam = function (c) {
    const T = this.T, hw = G.W / 2 / c.z, hh = G.H / 2 / c.z;
    if (T.w + 40 <= hw * 2) c.x = T.w / 2; else c.x = G.clamp(c.x, hw - 20, T.w + 20 - hw);
    const bottom = T.water + 40;
    c.y = Math.min(c.y, bottom - hh + this.padB / c.z);
    c.y = Math.max(c.y, -1900 + hh);
  };
  // look at a world point (the camera eases there); y is where it should sit on the screen (0..1 from the top)
  V.focus = function (x, y, k, sy) {
    if (this.free > 0) return;
    const z = this.tgt.z;
    this.tgt.x = x; this.tgt.y = y + ((sy == null ? 0.5 : sy) - 0.5) * (G.H / z) * -1; this.tgt.k = k || 3;
  };
  V.snapToTarget = function () { this.cam.x = this.tgt.x; this.cam.y = this.tgt.y; this.cam.z = this.tgt.z; this.clampCam(this.cam); };
  V.pan = function (dx, dy) { this.free = 6; this.tgt.x -= dx / this.cam.z; this.tgt.y -= dy / this.cam.z; this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; this.clampCam(this.cam); this.tgt.x = this.cam.x; this.tgt.y = this.cam.y; };
  V.zoomAt = function (f, sx, sy) {
    const z0 = this.cam.z, z1 = G.clamp(z0 * f, this.zf * 0.95, 2.6);
    const wx = this.toWorldX(sx), wy = this.toWorldY(sy);
    this.cam.z = this.tgt.z = this.userZ = z1;
    this.cam.x = wx - (sx - G.W / 2) / z1; this.cam.y = wy - (sy - G.H / 2) / z1;
    this.clampCam(this.cam); this.tgt.x = this.cam.x; this.tgt.y = this.cam.y; this.free = 6;
  };
  V.release = function () { this.free = 0; };
  V.toWorldX = function (sx) { return (sx - G.W / 2) / this.cam.z + this.cam.x; };
  V.toWorldY = function (sy) { return (sy - G.H / 2) / this.cam.z + this.cam.y; };
  V.sx = function (wx) { return (wx - this.cam.x) * this.cam.z + G.W / 2; };
  V.sy = function (wy) { return (wy - this.cam.y) * this.cam.z + G.H / 2; };
  V.inView = function (x, y, m) { const sx = this.sx(x), sy = this.sy(y); m = m || 0; return sx > m && sx < G.W - m && sy > m && sy < G.H - m; };

  V.update = function (dt) {
    this.t += dt;
    if (this.free > 0) this.free -= dt;
    const c = this.cam, g = this.tgt;
    if (!this.userZ) g.z = this.baseZ();
    const k = 1 - Math.exp(-(g.k || 3) * dt);
    const tg = { x: g.x, y: g.y, z: g.z }; this.clampCam(tg);
    c.z += (g.z - c.z) * Math.min(1, k * 1.2);
    c.x += (tg.x - c.x) * k; c.y += (tg.y - c.y) * k;
    this.clampCam(c);
    this.flush(false);
    // decorations that move: chimney smoke
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.22;
      for (const d of this.b.map.deco) if (d.k === 'smoke' && !d.dead && this.inView(d.x, d.y, -40)) G.fx.add({ x: d.x + (Math.random() - 0.5) * 3, y: d.y, vx: this.b.wind * 0.25 + (Math.random() - 0.5) * 6, vy: -16 - Math.random() * 8, life: 2.6, s: 2.6, c: 'rgba(200,205,220,0.55)', g: -4, drag: 0.4, soft: true });
    }
    G.fx.update(dt, this.T);
    // the snowfall drifts with the wind
    const w = this.b.wind * 0.9;
    for (const f of this.flakes) {
      f.ph += dt;
      f.x += (w * (0.5 + f.s * 0.3) + Math.sin(f.ph * 1.3) * 8) * dt;
      f.y += f.v * (0.6 + f.s * 0.3) * dt;
      if (f.y > G.H + 4) { f.y = -4; f.x = Math.random() * G.W; }
      if (f.x > G.W + 4) f.x = -4; else if (f.x < -4) f.x = G.W + 4;
    }
  };

  // ---------- drawing ----------
  const glowCache = {};
  function glowSprite(col) {
    if (glowCache[col]) return glowCache[col];
    const [c, x] = G.makeCanvas(64, 64);
    const g = x.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (glowCache[col] = c);
  }
  V.drawDeco = function (ctx, layer) {
    const T = this.T, t = this.t, b = this.b;
    for (const d of b.map.deco) {
      if (d.dead) continue;
      if (!T.at(d.ax, d.ay)) { d.dead = true; if (d.k !== 'smoke') G.fx.puff(d.x, d.y, 6, 'rgba(255,220,160,0.6)', 30, 2); continue; }
      if (!this.inView(d.x, d.y, -60)) continue;
      switch (d.k) {
        case 'glow':
          if (layer !== 'front') break;
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.32 + 0.04 * Math.sin(t * 1.7 + d.x);
          ctx.drawImage(glowSprite('rgba(255,190,100,0.9)'), d.x - 11, d.y - 11, 22, 22);
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
          break;
        case 'star':
          if (layer !== 'front') break;
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6;
          ctx.drawImage(glowSprite('rgba(255,200,110,1)'), d.x - 14, d.y - 14, 28, 28);
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#fff1c4'; G.starPath(ctx, d.x, d.y, 4.4, 1.7, 7, -Math.PI / 2); ctx.fill();
          break;
        case 'wreath':
          if (layer !== 'front') break;
          ctx.strokeStyle = '#1f5a34'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(d.x, d.y, 2.6, 0, TAU); ctx.stroke();
          ctx.fillStyle = '#d8282e'; ctx.fillRect(d.x - 0.8, d.y + 1.6, 1.6, 1.6);
          break;
        case 'lamp': {
          if (layer !== 'back') break;
          ctx.strokeStyle = '#1a1f30'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x, d.y - 32); ctx.quadraticCurveTo(d.x, d.y - 36, d.x + 4, d.y - 36); ctx.stroke();
          ctx.fillStyle = '#1a1f30'; ctx.fillRect(d.x + 1.5, d.y - 37, 6, 2.2);
          ctx.fillStyle = '#ffe2a0'; ctx.fillRect(d.x + 2.2, d.y - 34.8, 4.6, 1.6);
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55;
          ctx.drawImage(glowSprite('rgba(255,200,120,0.85)'), d.x + 4.5 - 26, d.y - 34 - 26, 52, 52);
          ctx.globalAlpha = 0.16; ctx.drawImage(glowSprite('rgba(255,210,140,1)'), d.x + 4.5 - 40, d.y - 30, 80, 40);
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
          break;
        }
        case 'flag': {
          if (layer !== 'back') break;
          ctx.strokeStyle = '#c8ccd8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x, d.y - 34); ctx.stroke();
          const dir = this.b.wind < 0 ? -1 : 1, wv = Math.min(1, Math.abs(this.b.wind) / 80 + 0.25);
          const seg = 6, fw = 16, fh = 10;
          const px = (i) => d.x + dir * (fw * i) / seg, py = (i, yy) => d.y - 33 + yy + Math.sin(t * 6 + i * 0.9) * 1.6 * (i / seg) * wv + (1 - wv) * (i / seg) * 5;
          for (let i = 0; i < seg; i++) {
            ctx.fillStyle = '#c8102e';
            ctx.beginPath(); ctx.moveTo(px(i), py(i, 0)); ctx.lineTo(px(i + 1) + dir * 0.3, py(i + 1, 0)); ctx.lineTo(px(i + 1) + dir * 0.3, py(i + 1, fh)); ctx.lineTo(px(i), py(i, fh)); ctx.fill();
            if (i === 2) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.min(px(i), px(i + 1)), py(i, 0), Math.abs(px(i + 1) - px(i)) * 0.9, fh); ctx.fillStyle = '#00205b'; ctx.fillRect(Math.min(px(i), px(i + 1)) + Math.abs(px(i + 1) - px(i)) * 0.25, py(i, 0), Math.abs(px(i + 1) - px(i)) * 0.4, fh); }
          }
          for (let i = 0; i < seg; i++) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.min(px(i), px(i + 1)), py(i, 3.6), Math.abs(px(i + 1) - px(i)) + 0.3, 2.6); ctx.fillStyle = '#00205b'; ctx.fillRect(Math.min(px(i), px(i + 1)), py(i, 4.3), Math.abs(px(i + 1) - px(i)) + 0.3, 1.2); }
          break;
        }
        case 'treestar': {
          if (layer !== 'front') break;
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6 + 0.15 * Math.sin(t * 2);
          ctx.drawImage(glowSprite('rgba(255,210,100,1)'), d.x - 30, d.y - 30, 60, 60);
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#ffd34a'; G.starPath(ctx, d.x, d.y, 7.5, 3, 5, -Math.PI / 2); ctx.fill();
          ctx.fillStyle = '#fff6d0'; G.starPath(ctx, d.x, d.y, 3.5, 1.4, 5, -Math.PI / 2); ctx.fill();
          break;
        }
        default: break;
      }
    }
  };

  // pose of a fighter for the art
  V.pose = function (c, o) {
    const b = this.b, tm = b.teams[c.team];
    const blink = (Math.floor(this.t * 1.3 + c.id * 0.77) % 5 === 0) && ((this.t * 1.3 + c.id * 0.77) % 1) < 0.12;
    return {
      t: this.t + c.id, face: c.face, walk: c.walkPh || 0, moving: o.moving && b.cur === c, air: !c.ground && !c.dead,
      hurt: c.hurtT > 0 ? 1 : 0, throwT: c.throwT || 0, aim: o.aim && b.cur === c ? o.aim : null, blink,
      celebrate: b.over && b.winner === c.team, color: G.COLORS[tm.color], seed: c.id, ko: c.koT ? c.koT / 0.6 : 0,
    };
  };
  V.drawChars = function (ctx, o) {
    const b = this.b, T = this.T;
    const order = b.chars.slice().sort((a, z) => (a.dead ? 0 : 1) - (z.dead ? 0 : 1) || (a === b.cur ? 1 : 0) - (z === b.cur ? 1 : 0));
    for (const c of order) {
      if (c.gone) continue;
      if (!this.inView(c.x, c.y - 13, -60)) continue;
      const tm = b.teams[c.team], fac = tm.faction;
      const p = this.pose(c, o);
      ctx.save();
      ctx.translate(Math.round(c.x * 4) / 4, Math.round(c.y * 4) / 4);
      if (c.dead) {
        if (c.drowned) {
          if (c.koT > 1.6) { ctx.restore(); continue; }
          ctx.translate(0, c.koT * 14);
          G.art.drawChar(ctx, fac, p);
        } else if (c.koT < 0.6) {
          // topple over, then become the marker
          ctx.rotate(-c.face * G.smooth(c.koT / 0.45) * 1.4);
          ctx.globalAlpha = 1 - G.smooth((c.koT - 0.35) / 0.25);
          G.art.drawChar(ctx, fac, p);
          ctx.globalAlpha = 1;
        } else G.art.drawMarker(ctx, fac, p);
        ctx.restore();
        continue;
      }
      // a soft shadow on the ground
      ctx.fillStyle = 'rgba(10,20,50,0.25)'; ctx.beginPath(); ctx.ellipse(0, 0, 7, 1.6, 0, 0, TAU); ctx.fill();
      if (b.cur === c && !b.over && (b.phase === 'start' || b.phase === 'act')) {
        // the one whose turn it is stands in a soft light
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.22 + 0.08 * Math.sin(this.t * 4);
        ctx.drawImage(glowSprite('rgba(255,240,200,1)'), -22, -38, 44, 44);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
      G.art.drawChar(ctx, fac, p);
      ctx.restore();
      // snow in front of the fighter: whatever terrain is inside its box is drawn over it (buried to the knees,
      // or all the way)
      const x0 = Math.floor(c.x - 9), y0 = Math.floor(c.y - HH - 8);
      if (T.count(x0, y0, x0 + 18, Math.floor(c.y) - 1)) ctx.drawImage(this.tc, x0, y0, 18, Math.floor(c.y) - y0, x0, y0, 18, Math.floor(c.y) - y0);
      if (c.buried) {
        // the tip of the cap shows where they are
        ctx.fillStyle = G.COLORS[tm.color].c; ctx.beginPath(); ctx.moveTo(c.x - 3, c.y - HH + 4); ctx.lineTo(c.x + 0.5, c.y - HH - 5 + Math.sin(this.t * 6) * 0.8); ctx.lineTo(c.x + 3, c.y - HH + 4); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(c.x + 0.5, c.y - HH - 5.5 + Math.sin(this.t * 6) * 0.8, 1.4, 0, TAU); ctx.fill();
      }
    }
  };
  V.drawProj = function (ctx, dt) {
    const b = this.b;
    for (const p of b.proj) {
      // a short trail
      const tr = p._tr || (p._tr = []);
      tr.push(p.x, p.y); if (tr.length > 24) tr.splice(0, 2);
      if (p.k !== 'avalanche' && p.mode !== 'rest') {
        for (let i = 0; i < tr.length - 2; i += 2) {
          const a = i / tr.length;
          ctx.fillStyle = p.k === 'rocket' ? `rgba(255,${160 + a * 80 | 0},80,${a * 0.7})` : p.k === 'gold' ? `rgba(255,220,120,${a * 0.6})` : `rgba(230,240,255,${a * 0.45})`;
          const s = 0.8 + a * 1.6;
          ctx.fillRect(tr[i] - s / 2, tr[i + 1] - s / 2, s, s);
        }
      }
      ctx.save(); ctx.translate(p.x, p.y);
      const rot = p.k === 'rocket' ? Math.atan2(p.vy, p.vx) : p.k === 'avalanche' ? (p._rot = (p._rot || 0) + (p.vx || 0) * dt / Math.max(4, p.R || 7)) : p.k === 'cone' ? (p._rot = (p._rot || 0) + (p.mode === 'rest' ? 0 : dt * 9)) : 0;
      if (p.k === 'avalanche') ctx.translate(0, -(p.mode === 'roll' ? p.R : 0));
      G.art.drawProj(ctx, p.k, { t: this.t, rot, R: p.k === 'avalanche' ? (p.mode === 'roll' ? p.R : 6) : 0 });
      if (p.k === 'cone' && G.WP.cone.fuse) {
        // the fuse burns: a spark that blinks faster towards the end
        const left = G.WP.cone.fuse - p.t;
        if (Math.sin(p.t * (8 + (3 - left) * 10)) > 0) { ctx.fillStyle = '#ffcf5a'; ctx.beginPath(); ctx.arc(0, -5.5, 1.3, 0, TAU); ctx.fill(); }
      }
      ctx.restore();
      if (p.k === 'rocket' && p.t < G.WP.rocket.burn) {
        const sp = Math.hypot(p.vx, p.vy) || 1;
        G.fx.add({ x: p.x - (p.vx / sp) * 8, y: p.y - (p.vy / sp) * 8, vx: -p.vx * 0.1 + (Math.random() - 0.5) * 40, vy: -p.vy * 0.1 + (Math.random() - 0.5) * 40, life: 0.4, s: 1.6, c: Math.random() < 0.5 ? '#ffd27a' : '#ff8a3a', g: 0, drag: 2, glow: true });
      }
      if (p.k === 'gold' && Math.random() < 0.5) G.fx.add({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 0.6, s: 1.2, c: '#ffe58a', g: 20, drag: 2, glow: true });
    }
  };
  V.drawWater = function (ctx) {
    const T = this.T, z = this.cam.z, t = this.t;
    const l = this.cam.x - G.W / 2 / z - 10, r = this.cam.x + G.W / 2 / z + 10, bot = this.cam.y + G.H / 2 / z + 10;
    if (bot < T.water) return;
    const top = T.water;
    const g = ctx.createLinearGradient(0, top, 0, top + 70);
    g.addColorStop(0, 'rgba(26,56,104,0.8)'); g.addColorStop(1, 'rgba(8,16,40,0.96)');
    ctx.fillStyle = g; ctx.fillRect(l, top, r - l, bot - top);
    // the moon's path on the water
    const mx = this.toWorldX(G.sky.moonScreen ? G.sky.moonScreen.x : G.W * 0.6);
    for (let i = 0; i < 10; i++) {
      const yy = top + 3 + i * 4.5, w = (10 - i) * 1.6 + Math.sin(t * 2 + i) * 2;
      ctx.fillStyle = `rgba(230,235,255,${0.22 - i * 0.018})`; ctx.fillRect(mx - w / 2 + Math.sin(t * 1.3 + i * 2) * 3, yy, w, 1);
    }
    ctx.beginPath();
    const step = Math.max(2, 6 / z);
    for (let x = Math.floor(l / step) * step; x <= r; x += step) {
      const y = top + Math.sin(x * 0.05 + t * 2) * 1.1 + Math.sin(x * 0.13 - t * 2.7) * 0.6;
      if (x === Math.floor(l / step) * step) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(170,210,255,0.55)'; ctx.lineWidth = 1.2 / Math.max(0.6, z); ctx.stroke();
  };

  // o: { aim, guide: [x, y, ...], tags, moving }
  V.draw = function (ctx, dt, o) {
    o = o || {};
    const b = this.b, c = this.cam, z = c.z;
    G.sky.build(b.map.theme, b.seed);
    const sh = G.fx.shake ? (Math.random() - 0.5) * G.fx.shake : 0, sh2 = G.fx.shake ? (Math.random() - 0.5) * G.fx.shake : 0;
    // where the town meets the ground on screen
    const horizon = G.lerp(G.H * 0.62, this.sy(560), 0.55);
    G.sky.draw(ctx, c, this.t, horizon, b.moonHit);
    ctx.save();
    ctx.translate(G.W / 2 + sh, G.H / 2 + sh2); ctx.scale(z, z); ctx.translate(-c.x, -c.y);
    this.drawDeco(ctx, 'back');
    ctx.imageSmoothingEnabled = z * G.rs < 3.2;
    ctx.drawImage(this.tc, 0, 0);
    ctx.imageSmoothingEnabled = true;
    this.drawDeco(ctx, 'front');
    for (const k of b.crates) if (!k.gone) { ctx.save(); ctx.translate(k.x, k.y); G.art.drawCrate(ctx, k, this.t); ctx.restore(); }
    this.drawChars(ctx, o);
    if (o.guide) {
      const pts = o.guide, k = Math.max(1, 1.6 / z);
      for (let i = 0; i < pts.length; i += 2) {
        const a = 1 - i / pts.length;
        ctx.fillStyle = `rgba(255,255,255,${0.3 + a * 0.6})`;
        ctx.beginPath(); ctx.arc(pts[i], pts[i + 1], (1.1 + a * 0.9) * k, 0, TAU); ctx.fill();
      }
    }
    this.drawProj(ctx, dt);
    G.fx.draw(ctx);
    this.drawWater(ctx);
    ctx.restore();
    // the snowfall in front shows the wind
    ctx.fillStyle = 'rgba(240,246,255,0.75)';
    for (const f of this.flakes) { ctx.globalAlpha = 0.35 + f.s * 0.25; ctx.fillRect(f.x, f.y, f.s, f.s); }
    ctx.globalAlpha = 1;
    if (o.tags !== false) this.drawTags(ctx);
    // words that pop up
    for (const w of G.fx.words) {
      const a = Math.min(1, (w.life - w.t) * 3) * Math.min(1, w.t * 10);
      const s = (15 + 6 * w.size) * G.u * (1 + 0.25 * Math.max(0, 1 - w.t * 6));
      G.ui.text(ctx, w.text, this.sx(w.x), this.sy(w.y), { size: s, weight: 900, align: 'center', color: w.col, alpha: a, sd: 2 });
    }
    if (G.fx.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${G.fx.flash * 0.5})`; ctx.fillRect(0, 0, G.W, G.H); }
  };
  V.drawTags = function (ctx) {
    const b = this.b, u = G.u;
    for (const c of b.chars) {
      if (c.dead) continue;
      const tm = b.teams[c.team];
      if (tm.ctrl === 'none') continue;
      const col = G.COLORS[tm.color];
      const x = this.sx(c.x), y = this.sy(c.y - HH - 9) - 4 * u;
      if (x < -40 || x > G.W + 40 || y < -40 || y > G.H + 40) continue;
      c.shown += (c.hp - c.shown) * Math.min(1, G.time ? 0.12 : 1);
      if (Math.abs(c.shown - c.hp) < 0.5) c.shown = c.hp;
      const hp = String(Math.max(0, Math.round(c.shown)));
      const fs = 11 * u, w = Math.max(24 * u, G.ui.measure(ctx, hp, fs, 800) + 10 * u), h = 15 * u;
      G.ui.fillRR(ctx, x - w / 2, y - h / 2, w, h, h / 2, col.d, col.c, 1.2);
      G.ui.text(ctx, hp, x, y + 0.5, { size: fs, weight: 800, align: 'center', color: '#ffffff', shadow: false });
      if (b.cur === c && !b.over && (b.phase === 'start' || b.phase === 'act')) {
        const nm = c.name;
        G.ui.text(ctx, nm, x, y - 13 * u, { size: 12 * u, weight: 800, align: 'center', color: col.l });
        const ay = y - 30 * u + Math.sin(this.t * 6) * 3 * u;
        ctx.fillStyle = col.c; ctx.beginPath(); ctx.moveTo(x - 6 * u, ay - 6 * u); ctx.lineTo(x + 6 * u, ay - 6 * u); ctx.lineTo(x, ay + 2 * u); ctx.closePath(); ctx.fill();
      }
    }
  };
})();
