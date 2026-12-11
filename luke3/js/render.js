'use strict';
/* Renderer: camera (follows the rider, zooms out with speed and big air), night sky with stars, moon and a
   live aurora, three parallax layers (the city by the fjord, forest hills with cabins and the tram, nearer
   hills), the slope itself with rim light and sparkle, houses, rails, pickups, the rider (vector, with a
   simulated scarf and a floppy hat), particles, snowfall, the snow slide and a vignette. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;
  const A = () => G.art.spr;
  const hash = (i, s) => G.hash(i, s);

  const R = (G.render = {
    cam: { x: 0, y: 0, z: 1, ppm: 40, ySlow: 0, vx: 0, shake: 0, sx: 0, sy: 0 },
    parts: [],
    snow: [],
    scarf: null,
    pom: { a: 0, v: 0 },
    track: [],
    aur: null,
    t: 0,
    lastX: 0,

    init() {
      this.snow = [];
      for (let i = 0; i < 140; i++) this.snow.push({ x: Math.random(), y: Math.random(), z: 0.25 + Math.pow(Math.random(), 1.6) * 1.5, ph: Math.random() * TAU });
      const [c, x] = G.makeCanvas(160, 56);
      this.aur = { c, x, img: x.createImageData(160, 56), n: 0 };
    },
    reset(world) {
      const r = world.r;
      this.parts.length = 0;
      this.track.length = 0;
      this.scarf = null;
      this.cam.x = r.x; this.cam.y = r.y + 2; this.cam.ySlow = this.cam.y; this.cam.z = 1;
      this.lastX = r.x;
      this.smoke = {};
    },
    basePPM() { return G.portrait ? Math.min(G.W / 18, G.H / 20) : Math.min(G.H / 15, G.W / 27); },
    anchor() { return G.portrait ? [0.21, 0.44] : [0.29, 0.5]; },
    toS(x, y) { const c = this.cam; return [(x - c.x) * c.ppm + c.ax * G.W + c.sx, (y - c.y) * c.ppm + c.ay * G.H + c.sy]; },
    kick(a) { this.cam.shake = Math.max(this.cam.shake, a); },

    // ---------- particles ----------
    spray(x, y, n, vx, vy, spread, size, life, kind, col) {
      if (G.lowFx()) n = Math.ceil(n / 2);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, sp = Math.random() * spread;
        this.parts.push({ x, y, vx: vx + Math.cos(a) * sp, vy: vy + Math.sin(a) * sp, t: 0, life: life * (0.6 + Math.random() * 0.6), s: size * (0.5 + Math.random()), kind: kind || 'snow', col });
      }
      if (this.parts.length > 700) this.parts.splice(0, this.parts.length - 700);
    },
    burst(x, y, kind, n) {
      if (kind === 'star') this.spray(x, y, n || 10, 0, -1, 5, 0.18, 0.5, 'glint', '#ffe08a');
      else if (kind === 'present') { this.spray(x, y, n || 16, 0, -2, 6, 0.2, 0.7, 'glint', '#fff2c0'); this.spray(x, y, 8, 0, -1, 4, 0.12, 0.9, 'confetti'); }
      else if (kind === 'confetti') this.spray(x, y, n || 40, 0, -6, 9, 0.14, 1.8, 'confetti');
      else if (kind === 'deliver') { this.spray(x, y, 26, 0, -5, 5, 0.22, 1.0, 'glint', '#ffd34a'); this.spray(x, y, 14, 0, -3, 3, 0.5, 1.4, 'smoke'); }
    },

    // ---------- per-frame update ----------
    update(dt, world) {
      this.t += dt;
      const r = world.r, c = this.cam, T = world.t;
      const crash = r.mode === 'crash' && world.crash;
      const fx = crash ? world.crash.body.x : r.x, fy = crash ? world.crash.body.y + 0.6 : r.y;
      const sp = Math.hypot(r.vx, r.vy);
      let hgt = 0;
      if (r.mode === 'air') { const gy = T.h(r.x); hgt = isFinite(gy) ? gy - r.y : 8; }
      let zt = 1 - 0.16 * G.smooth((sp - 12) / 14);
      if (hgt > 2) zt = Math.min(zt, (G.H * 0.62) / ((hgt + 3) * this.basePPM()));
      zt = Math.max(0.6, zt);
      c.z += (zt - c.z) * Math.min(1, dt * (zt < c.z ? 2.5 : 1.2));
      c.ppm = this.basePPM() * c.z;
      const [ax, ay] = this.anchor();
      const avC = world.av && !world.av.done ? G.clamp(1 - (fx - world.av.x) / 40, 0, 1) : 0;
      this.avShift = (this.avShift || 0) + (avC * 0.16 - (this.avShift || 0)) * Math.min(1, dt * 1.5);
      c.ax = ax + this.avShift; c.ay = ay;
      c.vx = (fx - c.x) / Math.max(dt, 1e-3);
      c.x = fx;
      let ga = T.h(fx + 14);
      if (!isFinite(ga)) ga = fy + 5;
      let ty = fy * 0.75 + ga * 0.25;
      if (r.mode === 'air') ty = Math.min(ty, (fy + Math.min(T.h(fx + 6), fy + 12)) / 2);
      c.y += (ty - c.y) * Math.min(1, dt * 3.5);
      // keep the rider comfortably on screen
      const syR = (fy - c.y) * c.ppm + ay * G.H;
      if (syR < G.H * 0.14) c.y = fy - (G.H * 0.14 - ay * G.H) / c.ppm;
      if (syR > G.H * 0.78) c.y = fy - (G.H * 0.78 - ay * G.H) / c.ppm;
      c.ySlow += (c.y - c.ySlow) * Math.min(1, dt * 0.35);
      if (c.shake > 0) { c.shake = Math.max(0, c.shake - dt * 3); const a = c.shake * 6; c.sx = (Math.random() - 0.5) * a; c.sy = (Math.random() - 0.5) * a; } else { c.sx = 0; c.sy = 0; }

      // sled track in the snow
      if (r.mode === 'ground' && !crash) {
        const last = this.track[this.track.length - 1];
        if (!last || last.br || r.x - last.x > 0.35) this.track.push({ x: r.x, y: r.y });
      } else if (this.track.length && !this.track[this.track.length - 1].br) this.track.push({ br: true, x: r.x });
      while (this.track.length && this.track[0].x < fx - 60) this.track.shift();

      // snow spray from the runners
      if (r.mode === 'ground' && !crash && r.s > 9) {
        const n = (r.s - 8) * dt * 2.2 + (world.hold ? 0.5 : 0);
        if (Math.random() < n) this.spray(r.x - 0.55, r.y - 0.05, 1, -r.vx * 0.12, -1.2 - Math.random() * 1.6, 1.2, 0.09, 0.6, 'snow');
      }
      if (r.mode === 'grind' || r.ridge) { if (Math.random() < dt * 40) this.spray(r.x - 0.2, r.y, 1, -r.vx * 0.3, -2, 3, 0.05, 0.35, 'spark', '#ffd27a'); }
      // cosmetic trail
      const trail = G.progress ? G.progress.d.equip.trail : 'none';
      if (trail !== 'none' && !crash && Math.random() < dt * (r.mode === 'air' ? 40 : 18)) {
        const col = trail === 'gnist' ? '#fff0b0' : trail === 'stjerner' ? '#ffd34a' : null;
        this.parts.push({ x: r.x - 0.7, y: r.y - 0.25, vx: -r.vx * 0.1, vy: -0.3, t: 0, life: trail === 'nordlys' ? 0.9 : 0.7, s: trail === 'stjerner' ? 0.22 : 0.12, kind: 'trail', trail, col, hue: (this.t * 120) % 360 });
      }
      if (r.boost > 0 && Math.random() < dt * 30) this.parts.push({ x: r.x - 0.6, y: r.y - 0.4, vx: -r.vx * 0.25, vy: 0, t: 0, life: 0.35, s: 0.1, kind: 'streak' });

      // chimney smoke
      for (const ch of T.chimneys) {
        if (Math.abs(ch.x - fx) > 45) continue;
        if (Math.random() < dt * 3) this.parts.push({ x: ch.x + (Math.random() - 0.5) * 0.2, y: ch.top - 0.2, vx: -0.4 + Math.random() * 0.3, vy: -0.9 - Math.random() * 0.4, t: 0, life: 3 + Math.random(), s: 0.5, kind: 'smoke' });
      }

      // particles
      const g = G.PHYS.g;
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.t += dt;
        if (p.t >= p.life) { this.parts.splice(i, 1); continue; }
        if (p.kind === 'snow' || p.kind === 'confetti') { p.vy += g * (p.kind === 'snow' ? 0.5 : 0.15) * dt; p.vx *= 1 - dt * 1.5; }
        else if (p.kind === 'spark') p.vy += g * 0.6 * dt;
        else if (p.kind === 'smoke') { p.vx += -0.2 * dt; p.vy *= 1 - dt * 0.3; p.s += dt * 0.35; }
        else if (p.kind === 'glint') { p.vx *= 1 - dt * 3; p.vy = p.vy * (1 - dt * 3) - 0.5 * dt; }
        p.x += p.vx * dt; p.y += p.vy * dt;
      }

      // scarf (verlet chain anchored at the neck) and the floppy hat tip
      this.updateScarf(dt, world);
      const acc = (r.mode === 'air' ? -r.spin * 0.6 : 0) + (world.events.some((e) => e.type === 'land') ? 6 : 0);
      this.pom.v += (-this.pom.a * 60 - this.pom.v * 6 + acc * 10) * dt;
      this.pom.a += this.pom.v * dt;
      this.pom.a = G.clamp(this.pom.a, -0.8, 0.8);

      // snowfall drifts with the camera
      const W = G.W, H = G.H;
      for (const f of this.snow) {
        f.x -= ((c.vx * c.ppm * 0.18 * f.z) / W + 0.004) * dt;
        f.y += ((14 + 26 * f.z) / H) * dt;
        f.x += Math.sin(this.t * 0.9 + f.ph) * 0.004 * dt;
        if (f.x < -0.05) f.x += 1.1; if (f.x > 1.05) f.x -= 1.1;
        if (f.y > 1.05) { f.y -= 1.1; f.x = Math.random(); }
      }
    },

    neckLocal(world) {
      const r = world.r, cr = r.crouch || 0;
      const lean = 0.18 + cr * 0.32;
      return [-0.2 + Math.sin(lean) * 0.47 - 0.04, -0.34 - Math.cos(lean) * 0.47 + 0.06];
    },
    updateScarf(dt, world) {
      const r = world.r;
      let ax, ay;
      if (r.mode === 'crash' && world.crash) { const b = world.crash.body; const [nx, ny] = [-0.05, -0.25]; ax = b.x + nx * Math.cos(b.a) - ny * Math.sin(b.a); ay = b.y + nx * Math.sin(b.a) + ny * Math.cos(b.a); }
      else { const [nx, ny] = this.neckLocal(world); const ca = Math.cos(r.ang), sa = Math.sin(r.ang); ax = r.x + nx * ca - ny * sa; ay = r.y + nx * sa + ny * ca; }
      const n = 8;
      const segL = 0.11 * (1 + Math.min(world.combo || 0, 12) * 0.09);
      if (!this.scarf) { this.scarf = []; for (let i = 0; i < n; i++) this.scarf.push({ x: ax - i * segL, y: ay, px: ax - i * segL, py: ay }); }
      const s = this.scarf;
      const dax = ax - s[0].x, day = ay - s[0].y;
      s[0].x = ax; s[0].y = ay; s[0].px = ax; s[0].py = ay;
      if (Math.abs(dax) + Math.abs(day) > 3) { for (let i = 1; i < n; i++) { s[i].x = ax - i * segL; s[i].y = ay; s[i].px = s[i].x; s[i].py = s[i].y; } }
      const spd = Math.hypot(r.vx, r.vy);
      for (let i = 1; i < n; i++) {
        const p = s[i];
        // carried along with the rider, then the airflow pushes it back and makes it flutter
        p.x += dax; p.y += day; p.px += dax; p.py += day;
        const vx = (p.x - p.px) * 0.86, vy = (p.y - p.py) * 0.86;
        p.px = p.x; p.py = p.y;
        p.x += vx - (0.6 + spd * 0.05) * dt * 0.6 + Math.sin(this.t * (14 + spd * 0.4) + i * 0.9) * 0.006 * Math.min(1, spd / 10);
        p.y += vy + (1.2 - Math.min(1, spd / 12)) * 0.5 * dt + Math.cos(this.t * 11 + i * 1.7) * 0.006 * Math.min(1, spd / 10);
      }
      for (let it = 0; it < 3; it++) {
        for (let i = 1; i < n; i++) {
          const a = s[i - 1], b = s[i];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, k = (d - segL) / d;
          if (i === 1) { b.x -= dx * k; b.y -= dy * k; }
          else { a.x += dx * k * 0.5; a.y += dy * k * 0.5; b.x -= dx * k * 0.5; b.y -= dy * k * 0.5; }
        }
      }
    },

    // ---------- drawing ----------
    draw(ctx, world, opts) {
      opts = opts || {};
      G.art.build();
      const W = G.W, H = G.H, c = this.cam, T = world.t, r = world.r;
      const night = G.smooth((c.x - 4500) / 6000);   // 0 = deep night, 1 = dawn
      this.drawSky(ctx, night);
      const bgOff = (c.y - c.ySlow) * c.ppm * 0.08;
      this.drawLayers(ctx, night, bgOff);
      // the visible world range
      const x0 = c.x - (c.ax * W + 40) / c.ppm, x1 = c.x + ((1 - c.ax) * W + 40) / c.ppm;
      this.drawLaneTrees(ctx, T, x0 - 4, x1 + 4);
      this.drawGaps(ctx, T, x0, x1);
      this.drawGround(ctx, T, x0, x1, night);
      this.drawTrack(ctx);
      this.drawHouses(ctx, T, x0, x1);
      this.drawRails(ctx, T, x0, x1);
      this.drawObjects(ctx, T, x0, x1);
      this.drawParts(ctx, false);
      if (!opts.noRider) this.drawRiderAll(ctx, world);
      this.drawParts(ctx, true);
      if (world.av) this.drawAvalanche(ctx, world);
      this.drawSnowfall(ctx);
      const v = A().vignette;
      if (v && G.quality === 0 && G.settings.quality !== 'low') ctx.drawImage(v, 0, 0, W, H);
    },

    skyKey: '', skyC: null,
    drawSky(ctx, night) {
      const W = G.W, H = G.H, S = A();
      // the gradient and the star field are painted together into one cached picture (less overdraw)
      const key = W + 'x' + H + ':' + G.art.key + ':' + Math.round(night * 30);
      if (key !== this.skyKey) {
        this.skyKey = key;
        const k = Math.min(G.rs, 1.5);
        const [c, x] = G.makeCanvas(W * k, H * k);
        x.scale(k, k);
        const mix = (a, b) => { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16); const f = (s) => Math.round(((pa >> s) & 255) * (1 - night) + ((pb >> s) & 255) * night); return `rgb(${f(16)},${f(8)},${f(0)})`; };
        const g = x.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, mix('#03061a', '#1b2d63'));
        g.addColorStop(0.45, mix('#0e1644', '#4a5a9a'));
        g.addColorStop(0.72, mix('#2a2a66', '#c98aa0'));
        g.addColorStop(1, mix('#4a3466', '#f0b080'));
        x.fillStyle = g; x.fillRect(0, 0, W, H);
        x.globalAlpha = 1 - night * 0.85;
        x.drawImage(S.stars, 0, 0, W, H * 0.75);
        this.skyC = c;
      }
      ctx.drawImage(this.skyC, 0, 0, W, H);
      // a few bright twinkling stars
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) {
        const sx = hash(i, 3) * W, sy = hash(i, 4) * H * 0.5, tw = 0.5 + 0.5 * Math.sin(this.t * (1.5 + hash(i, 5) * 2) + i);
        const s = (6 + hash(i, 6) * 8) * (0.6 + tw * 0.5);
        ctx.globalAlpha = (0.35 + tw * 0.5) * (1 - night);
        ctx.drawImage(S.cold, sx - s, sy - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // moon
      const ms = Math.min(W, H) * 0.42;
      ctx.drawImage(S.moon, W * (G.portrait ? 0.74 : 0.8) - ms / 2, H * 0.15 - ms / 2 + night * H * 0.25, ms, ms);
      // aurora
      const au = this.aur;
      if (!G.lowFx() || (au.n++ & 1) === 0) this.renderAurora();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.95 * (1 - night * 0.8);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(au.c, 0, -H * 0.02, W, H * (G.portrait ? 0.42 : 0.6));
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
    renderAurora() {
      const au = this.aur, d = au.img.data, AW = 160, AH = 56, t = this.t;
      const drift = this.cam.x * 0.0009;
      for (let i = 0; i < AW; i++) {
        const u = i / AW + drift;
        const base = 0.66 + 0.13 * Math.sin(u * 5.2 + t * 0.12) + 0.07 * Math.sin(u * 13.7 - t * 0.21);
        const base2 = 0.42 + 0.1 * Math.sin(u * 4.1 - t * 0.09 + 2) + 0.05 * Math.sin(u * 17 + t * 0.3);
        let I = (0.55 + 0.45 * Math.sin(u * 9 + t * 0.35 + 2 * Math.sin(u * 3.1 - t * 0.15))) * (0.55 + 0.45 * Math.sin(u * 2.3 + t * 0.08));
        I *= 0.75 + 0.25 * Math.sin(u * 70 + t * 1.6) * Math.sin(u * 31 - t * 0.7);
        let I2 = (0.5 + 0.5 * Math.sin(u * 6.3 - t * 0.27 + 1.3)) * 0.55;
        if (I < 0) I = 0; if (I2 < 0) I2 = 0;
        for (let j = 0; j < AH; j++) {
          const v = j / AH;
          const dd = base - v, dd2 = base2 - v;
          const a = dd < 0 ? Math.exp(dd * 28) : Math.exp(-dd * 3.4);
          const a2 = dd2 < 0 ? Math.exp(dd2 * 24) : Math.exp(-dd2 * 4.5);
          const up = G.clamp(dd * 2.2, 0, 1), up2 = G.clamp(dd2 * 2.5, 0, 1);
          const k = a * I, k2 = a2 * I2;
          const o = (j * AW + i) * 4;
          d[o] = Math.min(255, (40 + 150 * up) * k + (70 + 120 * up2) * k2);
          d[o + 1] = Math.min(255, (235 - 150 * up) * k + (200 - 140 * up2) * k2);
          d[o + 2] = Math.min(255, (130 + 110 * up) * k + (190 + 60 * up2) * k2);
          d[o + 3] = 255;
        }
      }
      au.x.putImageData(au.img, 0, 0);
    },

    drawLayers(ctx, night, bgOff) {
      const W = G.W, H = G.H, S = A(), c = this.cam;
      const bp = this.basePPM();
      const sc = H / 800;
      // far: the city by the fjord (its waterline sits on the horizon)
      const hz = this.horizon();
      const farY = hz - S.farH * 0.72 + bgOff * 0.3;
      let off = (c.x * bp * 0.022 + S.farW * 0.18) % S.farW;
      if (off < 0) off += S.farW;
      for (let k = -1; k <= 1; k++) {
        const dx = -off + k * S.farW;
        if (dx > W || dx + S.farW < 0) continue;
        ctx.drawImage(S.far, dx, farY, S.farW, S.farH);
      }
      const fogCol = night > 0.5 ? 'rgba(160,140,180,' : 'rgba(42,46,100,';
      // mid: forest hills with cabins and lights
      const vh = G.portrait ? Math.min(H, G.W * 1.5) : H;
      const midBase = hz + vh * 0.24 + bgOff * 0.6;
      const offM = c.x * bp * 0.09;
      const hm = (lx) => midBase - vh * (0.115 + 0.045 * Math.sin(lx * 0.0019 / sc) + 0.03 * Math.sin(lx * 0.0051 / sc + 1) + 0.012 * Math.sin(lx * 0.013 / sc + 2));
      this.hillPath(ctx, hm, offM, '#1c2852', night > 0.5 ? '#3a3460' : '#20244e', midBase - vh * 0.2, midBase + vh * 0.06);
      const stepM = 11 * sc;
      const i0 = Math.floor((offM - 60 * sc) / stepM), i1 = Math.ceil((offM + W + 60 * sc) / stepM);
      for (let i = i0; i <= i1; i++) {
        const lx = i * stepM + hash(i, 11) * stepM * 0.8;
        const zid = this.zoneOfLayer(lx, offM, 0.09);
        const dens = { fjell: 0.25, skog: 0.85, vann: 0.5, grend: 0.55, by: 0.35 }[zid] || 0.6;
        const hv = hash(i, 12);
        const sx = lx - offM, gy = hm(lx);
        if ((zid === 'grend' || zid === 'by' || zid === 'skog') && hash(i, 15) < (zid === 'skog' ? 0.03 : 0.1)) {
          const cs = S.cabinMid[i & 1], cw = 34 * sc * (0.8 + hv * 0.4);
          ctx.drawImage(cs, sx - cw / 2, gy - cw * 0.62, cw, cw * 0.75);
          continue;
        }
        if (hv > dens) continue;
        const th = (22 + hash(i, 13) * 30) * sc;
        const ts = S.treesMid[((i % 3) + 3) % 3];
        ctx.drawImage(ts, sx - th * 0.31, gy - th * 0.85, th * 0.62, th);
      }
      // the tram on its line along the hill (now and then)
      this.drawTram(ctx, hm, offM, sc);
      let g = ctx.createLinearGradient(0, midBase - vh * 0.12, 0, midBase + vh * 0.05);
      g.addColorStop(0, fogCol + '0)'); g.addColorStop(1, fogCol + '0.5)');
      ctx.fillStyle = g; ctx.fillRect(0, midBase - vh * 0.12, W, vh * 0.17 + 2);
      // near: closer hills with bigger trees, houses with lit windows in town
      const nearBase = hz + vh * 0.42 + bgOff;
      const offN = c.x * bp * 0.22;
      const hn = (lx) => nearBase - vh * (0.14 + 0.05 * Math.sin(lx * 0.0013 / sc + 4) + 0.035 * Math.sin(lx * 0.0043 / sc) + 0.015 * Math.sin(lx * 0.011 / sc + 1));
      this.hillPath(ctx, hn, offN, '#26336a', night > 0.5 ? '#3e3a66' : '#262c58', nearBase - vh * 0.22, nearBase + vh * 0.08);
      const stepN = 16 * sc;
      const j0 = Math.floor((offN - 120 * sc) / stepN), j1 = Math.ceil((offN + W + 120 * sc) / stepN);
      for (let i = j0; i <= j1; i++) {
        const lx = i * stepN + hash(i, 21) * stepN * 0.7;
        const zid = this.zoneOfLayer(lx, offN, 0.22);
        const sx = lx - offN, gy = hn(lx);
        const town = zid === 'grend' || zid === 'by';
        if ((town && hash(i, 25) < 0.16) || (zid === 'skog' && hash(i, 25) < 0.025) || (zid === 'fjell' && hash(i, 25) < 0.012)) {
          const cw = 60 * sc * (0.85 + hash(i, 26) * 0.3);
          ctx.drawImage(S.cabinNear[i & 1], sx - cw / 2, gy - cw * 0.66, cw, cw * 0.75);
          continue;
        }
        if (town && hash(i, 27) < 0.12) { this.lamp(ctx, sx, gy, 40 * sc); continue; }
        const dens = { fjell: 0.3, skog: 0.75, vann: 0.45, grend: 0.4, by: 0.25 }[zid] || 0.5;
        if (hash(i, 22) > dens) continue;
        const th = (40 + hash(i, 23) * 50) * sc;
        ctx.drawImage(S.treesMid[(((i + 1) % 3) + 3) % 3], sx - th * 0.31, gy - th * 0.88, th * 0.62, th);
      }
      g = ctx.createLinearGradient(0, nearBase - vh * 0.12, 0, nearBase + vh * 0.06);
      g.addColorStop(0, fogCol + '0)'); g.addColorStop(1, fogCol + '0.4)');
      ctx.fillStyle = g; ctx.fillRect(0, nearBase - vh * 0.12, W, vh * 0.18 + 2);
    },
    horizon() { return G.portrait ? G.H * 0.47 : G.H * 0.54; },
    zoneOfLayer(lx, off, p) {
      // the scenery at a layer position belongs to where the rider is when it passes the rider's screen x
      return G.zoneAt((lx - this.cam.ax * G.W) / (this.basePPM() * p)).id;
    },
    hillPath(ctx, f, off, top, bot, y0, y1) {
      const H = G.H;
      ctx.beginPath();
      ctx.moveTo(-2, H + 2);
      const st = 16;
      for (let sx = -2; sx <= G.W + st; sx += st) ctx.lineTo(sx, f(sx + off));
      ctx.lineTo(G.W + st, H + 2);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, top); g.addColorStop(1, bot);
      ctx.fillStyle = g; ctx.fill();
      // moonlit snow along the crest
      ctx.beginPath();
      for (let sx = -2; sx <= G.W + st; sx += st) ctx.lineTo(sx, f(sx + off) + 1);
      ctx.strokeStyle = 'rgba(170,190,240,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
    },
    lamp(ctx, sx, gy, h) {
      ctx.strokeStyle = '#141a33'; ctx.lineWidth = Math.max(1, h * 0.04);
      ctx.beginPath(); ctx.moveTo(sx, gy); ctx.lineTo(sx, gy - h); ctx.stroke();
      const S = A();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(S.warm, sx - h * 0.35, gy - h - h * 0.35, h * 0.7, h * 0.7);
      ctx.globalCompositeOperation = 'source-over';
    },
    drawTram(ctx, hm, off, sc) {
      // a line along the hill: poles + wire, and a tram that passes every ~35 s
      const zid = G.zoneAt(this.cam.x).id;
      if (zid !== 'skog' && zid !== 'fjell' && zid !== 'grend') return;
      const W = G.W, S = A();
      const lineY = (sx) => hm(sx + off) + 10 * sc;
      ctx.strokeStyle = 'rgba(20,26,50,0.8)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let sx = 0; sx <= W; sx += 20) ctx.lineTo(sx, lineY(sx) - 22 * sc);
      ctx.stroke();
      const period = 36, ph = (this.t % period) / period;
      if (ph < 0.03 && !this.tramRang) { this.tramRang = true; this.tramDing = true; } else if (ph > 0.5) this.tramRang = false;
      const tw = 120 * sc;
      const tx = -tw + ph * (W + tw * 2) * 1.6;
      if (tx < W + tw) {
        const ty = lineY(tx + tw / 2);
        const ang = Math.atan2(lineY(tx + tw) - lineY(tx), tw);
        ctx.save(); ctx.translate(tx, ty); ctx.rotate(ang);
        ctx.drawImage(S.tram, 0, -tw * 0.42, tw, tw * 0.42);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.5;
        ctx.drawImage(S.warm, -tw * 0.1, -tw * 0.45, tw * 1.2, tw * 0.6);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    },

    // big spruces set back from the line, drawn before the snow so their trunks sink behind the ridge
    drawLaneTrees(ctx, T, x0, x1) {
      const S = A(), c = this.cam, ppm = c.ppm;
      const step = 2.6;
      const i0 = Math.floor(x0 / step), i1 = Math.ceil(x1 / step);
      for (let i = i0; i <= i1; i++) {
        const x = i * step + hash(i, 31) * step;
        const zid = G.zoneAt(x).id;
        const dens = { fjell: 0.18, skog: 0.55, vann: 0.3, grend: 0.22, by: 0.12 }[zid] || 0.3;
        if (hash(i, 32) > dens) continue;
        const p = T.pieceAt(x);
        if (!p || p.kind === 'gap' || p.surf !== 'snow') continue;
        let near = false;
        for (const h of T.houses) if (x > h.x0 - 3 && x < h.x1 + 2) { near = true; break; }
        if (near) continue;
        const gy = G.pieceY(p, x);
        const depth = 0.5 + hash(i, 33) * 2.5;
        const th = (3.5 + hash(i, 34) * 4.5) * (1 - depth * 0.08);
        const [sx, sy] = this.toS(x, gy + depth);
        const hp = th * ppm;
        ctx.drawImage(S.trees[i & 3], sx - hp * 0.31, sy - hp, hp * 0.62, hp);
      }
    },

    // a ravine: dark depths between the lip and the far edge, icy walls on both sides
    drawGaps(ctx, T, x0, x1) {
      const ppm = this.cam.ppm, H = G.H;
      for (const g of T.gaps) {
        if (g.x1 < x0 - 2 || g.x0 > x1 + 2) continue;
        const [ax, ay] = this.toS(g.x0, g.y0), [bx, by] = this.toS(g.x1, g.y1);
        const top = Math.min(ay, by);
        const gr = ctx.createLinearGradient(0, top, 0, Math.max(top + 1, Math.min(H, top + 9 * ppm)));
        gr.addColorStop(0, '#3a4a86'); gr.addColorStop(0.35, '#16204a'); gr.addColorStop(1, '#03050f');
        ctx.beginPath(); ctx.moveTo(ax - 1, ay); ctx.lineTo(bx + 1, by); ctx.lineTo(bx + 1, H + 2); ctx.lineTo(ax - 1, H + 2); ctx.closePath();
        ctx.fillStyle = gr; ctx.fill();
        // the far wall catches some moonlight, the near one is in shadow
        const wg = ctx.createLinearGradient(0, by, 0, by + 5 * ppm);
        wg.addColorStop(0, 'rgba(170,200,255,0.55)'); wg.addColorStop(1, 'rgba(120,150,220,0)');
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - 0.5 * ppm, by + 1.2 * ppm); ctx.lineTo(bx - 0.2 * ppm, by + 2.6 * ppm); ctx.lineTo(bx - 0.7 * ppm, by + 5 * ppm); ctx.lineTo(bx + 1, by + 5 * ppm); ctx.closePath();
        ctx.fillStyle = wg; ctx.fill();
        const lg = ctx.createLinearGradient(0, ay, 0, ay + 5 * ppm);
        lg.addColorStop(0, 'rgba(20,28,70,0.9)'); lg.addColorStop(1, 'rgba(10,14,40,0)');
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + 0.45 * ppm, ay + 1.4 * ppm); ctx.lineTo(ax + 0.2 * ppm, ay + 3 * ppm); ctx.lineTo(ax + 0.6 * ppm, ay + 5 * ppm); ctx.lineTo(ax - 1, ay + 5 * ppm); ctx.closePath();
        ctx.fillStyle = lg; ctx.fill();
        // icicles under the lip
        ctx.fillStyle = 'rgba(220,236,255,0.8)';
        for (let k = 0; k < 4; k++) { const ix = ax + (0.05 + k * 0.12) * ppm; ctx.beginPath(); ctx.moveTo(ix - 0.04 * ppm, ay); ctx.lineTo(ix + 0.04 * ppm, ay); ctx.lineTo(ix, ay + (0.3 + (k % 2) * 0.25) * ppm); ctx.fill(); }
        // mist far down
        ctx.globalAlpha = 0.25;
        const mx = (ax + bx) / 2, my = Math.min(H - 10, top + 7 * ppm);
        ctx.drawImage(A().puff, mx - (bx - ax), my - 1.5 * ppm, (bx - ax) * 2, 3 * ppm);
        ctx.globalAlpha = 1;
      }
    },

    // the snow: filled from the surface down, with rim light, a soft under-band and sparkles
    drawGround(ctx, T, x0, x1, night) {
      const c = this.cam, ppm = c.ppm, H = G.H;
      const step = Math.max(0.25, 7 / ppm);
      const runs = [];
      let cur = null;
      const i0 = Math.max(0, T.pieceIndex(x0) < 0 ? 0 : T.pieceIndex(x0));
      for (let i = i0; i < T.pieces.length; i++) {
        const p = T.pieces[i];
        if (p.x0 > x1) break;
        if (p.x1 < x0) continue;
        if (p.kind === 'gap') { if (cur) { runs.push(cur); cur = null; } continue; }
        if (!cur) cur = [];
        const a = Math.max(p.x0, x0 - 1), b = Math.min(p.x1, x1 + 1);
        for (let x = a; x < b; x += step) cur.push(this.toS(x, G.pieceY(p, x)), p.surf);
        cur.push(this.toS(b - 1e-6, G.pieceY(p, b - 1e-6)), p.surf);
      }
      if (cur) runs.push(cur);
      const [, ry] = this.toS(c.x, c.y);
      const gr = ctx.createLinearGradient(0, ry - 60, 0, ry + H * 0.7);
      gr.addColorStop(0, night > 0.5 ? '#f4ecf0' : '#e6eeff');
      gr.addColorStop(0.25, night > 0.5 ? '#c4c0d8' : '#aebee6');
      gr.addColorStop(1, '#4a5890');
      for (const run of runs) {
        if (run.length < 4) continue;
        ctx.beginPath();
        ctx.moveTo(run[0][0], H + 4);
        for (let k = 0; k < run.length; k += 2) ctx.lineTo(run[k][0], run[k][1]);
        ctx.lineTo(run[run.length - 2][0], H + 4);
        ctx.closePath();
        ctx.fillStyle = gr; ctx.fill();
        // drifts deeper down: soft bands that follow the surface give the snow some depth
        ctx.lineJoin = 'round';
        for (const [dep, wd, al] of [[2.2, 1.6, 0.06], [5.5, 2.6, 0.05], [10, 4, 0.05]]) {
          ctx.beginPath();
          for (let k = 0; k < run.length; k += 4) ctx.lineTo(run[k][0], run[k][1] + dep * ppm);
          ctx.strokeStyle = `rgba(60,76,150,${al})`; ctx.lineWidth = wd * ppm; ctx.stroke();
          ctx.beginPath();
          for (let k = 0; k < run.length; k += 4) ctx.lineTo(run[k][0], run[k][1] + (dep - wd * 0.5) * ppm);
          ctx.strokeStyle = `rgba(255,255,255,${al})`; ctx.lineWidth = Math.max(1, 0.1 * ppm); ctx.stroke();
        }
        // under-band: soft blue shade just below the rim
        ctx.beginPath();
        for (let k = 0; k < run.length; k += 2) ctx.lineTo(run[k][0], run[k][1] + 7);
        ctx.strokeStyle = 'rgba(70,90,160,0.16)'; ctx.lineWidth = 10; ctx.stroke();
        // rim
        ctx.beginPath();
        for (let k = 0; k < run.length; k += 2) ctx.lineTo(run[k][0], run[k][1] + 0.8);
        ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
      }
      // rock faces at drops
      for (const cl of T.cliffs) {
        if (cl.x < x0 - 2 || cl.x > x1 + 2 || cl.kind !== 'rock') continue;
        const [sx, sy0] = this.toS(cl.x, cl.y0), [, sy1] = this.toS(cl.x, cl.y1);
        const hh = sy1 - sy0, w = Math.max(1.4 * ppm, hh * 0.5);
        // a rocky face that fades back into the snow behind it
        ctx.beginPath();
        ctx.moveTo(sx - w * 0.35, sy0 + 0.25 * ppm);
        ctx.lineTo(sx + 0.05 * ppm, sy0 + 0.1 * ppm);
        ctx.lineTo(sx + 0.22 * ppm, sy0 + hh * 0.35);
        ctx.lineTo(sx + 0.08 * ppm, sy0 + hh * 0.7);
        ctx.lineTo(sx + 0.2 * ppm, sy1 + 2);
        ctx.lineTo(sx - w * 1.2, sy1 + 0.6 * ppm);
        ctx.closePath();
        const rg = ctx.createLinearGradient(sx - w * 1.2, 0, sx + 0.25 * ppm, 0);
        rg.addColorStop(0, 'rgba(90,104,150,0)'); rg.addColorStop(0.55, 'rgba(70,80,120,0.85)'); rg.addColorStop(1, '#7a84a8');
        ctx.fillStyle = rg; ctx.fill();
        ctx.strokeStyle = 'rgba(30,36,64,0.45)'; ctx.lineWidth = Math.max(1, 0.05 * ppm);
        for (let k = 1; k < 5; k++) { const yy = sy0 + hh * k / 5; ctx.beginPath(); ctx.moveTo(sx - w * (0.25 + 0.12 * (k & 1)), yy + 0.2 * ppm); ctx.lineTo(sx + 0.12 * ppm, yy); ctx.stroke(); }
        // snow ledges on the face and a cornice at the top
        ctx.fillStyle = 'rgba(240,244,255,0.9)';
        for (let k = 1; k < 4; k++) { const yy = sy0 + hh * (k / 4) - 2; ctx.beginPath(); ctx.ellipse(sx - w * 0.15, yy, w * 0.22, Math.max(1.5, 0.08 * ppm), -0.1, 0, TAU); ctx.fill(); }
        ctx.beginPath(); ctx.ellipse(sx - w * 0.2, sy0 + 1, w * 0.38, 0.18 * ppm, 0, 0, TAU); ctx.fillStyle = '#f4f7ff'; ctx.fill();
      }
      // ice on frozen lakes: glassy band with streaks and a hint of the aurora
      for (let i = i0; i < T.pieces.length; i++) {
        const p = T.pieces[i];
        if (p.x0 > x1) break;
        if (p.surf !== 'ice' || p.x1 < x0) continue;
        const [ax, ay] = this.toS(p.x0, p.y0), [bx, by] = this.toS(p.x1, p.y1);
        const th = 0.7 * ppm;
        const ig = ctx.createLinearGradient(0, ay, 0, ay + th);
        ig.addColorStop(0, 'rgba(200,240,255,0.95)'); ig.addColorStop(0.3, 'rgba(120,190,230,0.85)'); ig.addColorStop(1, 'rgba(60,110,170,0.0)');
        ctx.fillStyle = ig;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(bx, by + th); ctx.lineTo(ax, ay + th); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.clip();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.35;
        ctx.drawImage(this.aur.c, ax, ay - th * 0.2, bx - ax, th * 1.4);
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
        for (let k = 0; k < 6; k++) { const sx = ax + ((bx - ax) * (k + hash(k + i, 41))) / 6; ctx.beginPath(); ctx.moveTo(sx, ay + th * 0.15); ctx.lineTo(sx + th * 0.6, ay + th * 0.5); ctx.stroke(); }
        ctx.restore();
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(230,250,255,1)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      }
      // sparkles in the snow
      ctx.fillStyle = '#ffffff';
      const sp = 0.8, k0 = Math.floor(x0 / sp), k1 = Math.ceil(x1 / sp);
      for (let k = k0; k <= k1; k++) {
        if (hash(k, 51) > 0.35) continue;
        const x = k * sp + hash(k, 52) * sp;
        const tw = Math.sin(this.t * 2.5 + hash(k, 53) * 40);
        if (tw < 0.55) continue;
        const y = T.h(x);
        if (!isFinite(y)) continue;
        const [sx, sy] = this.toS(x, y + 0.08 + hash(k, 54) * 0.5);
        const s = (tw - 0.55) * 4;
        ctx.globalAlpha = Math.min(1, s);
        ctx.fillRect(sx - s, sy - 0.5, s * 2, 1); ctx.fillRect(sx - 0.5, sy - s, 1, s * 2);
      }
      ctx.globalAlpha = 1;
    },

    drawTrack(ctx) {
      const tr = this.track;
      if (tr.length < 2) return;
      ctx.beginPath();
      let pen = false;
      for (const p of tr) {
        if (p.br) { pen = false; continue; }
        const [sx, sy] = this.toS(p.x, p.y + 0.05);
        if (!pen) { ctx.moveTo(sx, sy); pen = true; } else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = 'rgba(120,140,200,0.35)'; ctx.lineWidth = Math.max(1, this.cam.ppm * 0.05); ctx.stroke();
    },

    drawHouses(ctx, T, x0, x1) {
      const ppm = this.cam.ppm;
      for (const h of T.houses) {
        if (h.x1 + 1 < x0 || h.x0 - 1 > x1) continue;
        const e = G.art.houseSprite(h, T);
        const [sx, sy] = this.toS(e.x0, e.top);
        ctx.drawImage(e.c, sx, sy, e.w * ppm, e.h * ppm);
        if (h.chimney.done && h.chimney.glowT == null) h.chimney.glowT = this.t;
      }
    },

    drawRails(ctx, T, x0, x1) {
      const ppm = this.cam.ppm, S = A();
      for (const rl of T.rails) {
        if (rl.x1 < x0 || rl.x0 > x1) continue;
        const pts = rl.pts;
        if (rl.kind === 'fence') {
          // posts down to the snow, then the top rail
          ctx.strokeStyle = '#5a3a26'; ctx.lineWidth = Math.max(2, 0.12 * ppm); ctx.lineCap = 'butt';
          for (let x = pts[1][0]; x <= rl.x1; x += 1.7) {
            const [sx, sy] = this.toS(x, G.railY(rl, x)), [, gy] = this.toS(x, T.h(x) + 0.1);
            ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, gy); ctx.stroke();
          }
          ctx.strokeStyle = '#6e4a30'; ctx.lineWidth = Math.max(2, 0.07 * ppm);
          ctx.beginPath();
          for (let x = pts[1][0] + 0.4; x <= rl.x1; x += 0.5) { const [sx, sy] = this.toS(x, G.railY(rl, x) + 0.42); ctx.lineTo(sx, sy); }
          ctx.stroke();
          ctx.beginPath();
          for (const p of pts) { const [sx, sy] = this.toS(p[0], p[1] + 0.05); ctx.lineTo(sx, sy); }
          ctx.strokeStyle = '#8a5c3a'; ctx.lineWidth = Math.max(3, 0.13 * ppm); ctx.lineCap = 'round'; ctx.stroke();
          ctx.beginPath();
          for (const p of pts) { const [sx, sy] = this.toS(p[0], p[1] - 0.02); ctx.lineTo(sx, sy); }
          ctx.strokeStyle = '#f4f8ff'; ctx.lineWidth = Math.max(2, 0.07 * ppm); ctx.stroke();
          ctx.lineCap = 'butt';
        } else {
          // garland between two lamp posts
          for (const x of [rl.x0, rl.x1]) {
            const gy = T.h(x), top = G.railY(rl, x);
            const [sx, sy] = this.toS(x, gy), [, ty] = this.toS(x, top - 0.6);
            ctx.strokeStyle = '#1a2036'; ctx.lineWidth = Math.max(2, 0.12 * ppm);
            ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, ty); ctx.stroke();
            ctx.fillStyle = '#1a2036'; ctx.fillRect(sx - 0.18 * ppm, ty - 0.35 * ppm, 0.36 * ppm, 0.4 * ppm);
            ctx.fillStyle = '#ffe2a0'; ctx.fillRect(sx - 0.12 * ppm, ty - 0.28 * ppm, 0.24 * ppm, 0.26 * ppm);
            ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(S.warm, sx - 1.6 * ppm, ty - 1.7 * ppm, 3.2 * ppm, 3.2 * ppm);
            ctx.globalCompositeOperation = 'source-over';
          }
          ctx.beginPath();
          for (const p of pts) { const [sx, sy] = this.toS(p[0], p[1]); ctx.lineTo(sx, sy); }
          ctx.strokeStyle = '#2a5a36'; ctx.lineWidth = Math.max(3, 0.16 * ppm); ctx.lineCap = 'round'; ctx.stroke();
          ctx.strokeStyle = 'rgba(240,248,255,0.9)'; ctx.lineWidth = Math.max(1, 0.05 * ppm);
          ctx.beginPath();
          for (const p of pts) { const [sx, sy] = this.toS(p[0], p[1] - 0.06); ctx.lineTo(sx, sy); }
          ctx.stroke();
          const cols = ['#ff5a6a', '#ffd34a', '#6aff9a', '#6ab0ff'];
          ctx.globalCompositeOperation = 'lighter';
          for (let k = 0; k < 14; k++) {
            const x = rl.x0 + ((rl.x1 - rl.x0) * (k + 0.5)) / 14;
            const [sx, sy] = this.toS(x, G.railY(rl, x) + 0.12);
            const on = Math.sin(this.t * 3 + k) > -0.3;
            if (!on) continue;
            ctx.fillStyle = cols[k % 4];
            ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.5, 0.07 * ppm), 0, TAU); ctx.fill();
          }
          ctx.globalCompositeOperation = 'source-over';
          ctx.lineCap = 'butt';
        }
      }
    },

    drawObjects(ctx, T, x0, x1) {
      const ppm = this.cam.ppm, S = A(), t = this.t;
      // snow piles
      for (const pl of T.piles) {
        if (pl.x < x0 - 3 || pl.x > x1 + 3) continue;
        const w = pl.w * 1.35, h = pl.h;
        const [ax, ay] = this.toS(pl.x - w, T.h(pl.x - w) + 0.05), [bx, by] = this.toS(pl.x + w, T.h(pl.x + w) + 0.05);
        const [cx, cy] = this.toS(pl.x, pl.y - h);
        ctx.beginPath(); ctx.moveTo(ax, ay);
        ctx.bezierCurveTo(ax + (cx - ax) * 0.4, cy, cx - (cx - ax) * 0.3, cy - 0.12 * ppm, cx, cy - 0.1 * ppm);
        ctx.bezierCurveTo(cx + (bx - cx) * 0.3, cy - 0.12 * ppm, bx - (bx - cx) * 0.4, cy, bx, by);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, cy, 0, Math.max(ay, by));
        g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#b8c8ee');
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(150,170,220,0.6)'; ctx.lineWidth = 1; ctx.stroke();
        // a little red flag marks it
        ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = Math.max(1, 0.04 * ppm);
        ctx.beginPath(); ctx.moveTo(cx + 0.2 * ppm, cy); ctx.lineTo(cx + 0.2 * ppm, cy - 0.9 * ppm); ctx.stroke();
        ctx.fillStyle = '#e03040';
        const fw = Math.sin(t * 6 + pl.id) * 0.06;
        ctx.beginPath(); ctx.moveTo(cx + 0.2 * ppm, cy - 0.9 * ppm); ctx.lineTo(cx + (0.55 + fw) * ppm, cy - 0.78 * ppm); ctx.lineTo(cx + 0.2 * ppm, cy - 0.64 * ppm); ctx.fill();
      }
      // rocks and logs
      for (const k of T.rocks) {
        if (k.x1 < x0 - 2 || k.x0 > x1 + 2) continue;
        const w = (k.x1 - k.x0) * 1.12, hh = k.base - k.top;
        const [sx, sy] = this.toS(k.x - w / 2, k.top - hh * 0.08);
        const spr = k.kind === 'log' ? S.log : S.rocks[k.id % 3];
        ctx.drawImage(spr, sx, sy, w * ppm, hh * 1.2 * ppm);
      }
      // pickups
      for (const it of T.items) {
        if (it.taken || it.x < x0 - 1 || it.x > x1 + 1) continue;
        const bob = Math.sin(t * 3 + it.id) * 0.08;
        const [sx, sy] = this.toS(it.x, it.y + bob);
        if (it.kind === 'star') {
          const s = 0.95 * ppm * (1 + Math.sin(t * 5 + it.id * 0.7) * 0.06);
          ctx.drawImage(S.star, sx - s, sy - s, s * 2, s * 2);
        } else {
          const s = 0.85 * ppm;
          ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.sin(t * 2 + it.id) * 0.12);
          ctx.drawImage(S.present[it.c % S.present.length], -s, -s, s * 2, s * 2);
          ctx.restore();
        }
      }
      // delivered chimneys glow for a moment
      ctx.globalCompositeOperation = 'lighter';
      for (const ch of T.chimneys) {
        if (!ch.done || ch.glowT == null || ch.x < x0 || ch.x > x1) continue;
        const a = 1 - (this.t - ch.glowT) / 1.2;
        if (a <= 0) continue;
        const [sx, sy] = this.toS(ch.x, ch.top);
        ctx.globalAlpha = a;
        ctx.drawImage(S.gold, sx - 1.6 * ppm, sy - 1.6 * ppm, 3.2 * ppm, 3.2 * ppm);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },

    drawParts(ctx, front) {
      const ppm = this.cam.ppm, S = A();
      for (const p of this.parts) {
        const isFront = p.kind === 'glint' || p.kind === 'confetti' || p.kind === 'spark' || p.kind === 'streak' || p.kind === 'trail';
        if (isFront !== front) continue;
        const [sx, sy] = this.toS(p.x, p.y);
        const a = 1 - p.t / p.life;
        if (p.kind === 'snow') {
          const s = p.s * ppm * 2;
          ctx.globalAlpha = Math.min(1, a * 1.4);
          ctx.drawImage(S.flake, sx - s, sy - s, s * 2, s * 2);
        } else if (p.kind === 'smoke') {
          const s = p.s * ppm;
          ctx.globalAlpha = 0.22 * a * Math.min(1, p.t * 2);
          ctx.drawImage(S.puff, sx - s, sy - s, s * 2, s * 2);
        } else if (p.kind === 'glint' || p.kind === 'spark') {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = a;
          const s = p.s * ppm * (p.kind === 'spark' ? 1 : 1.6);
          ctx.drawImage(p.col === '#ffd34a' || p.kind === 'spark' ? S.gold : S.warm, sx - s, sy - s, s * 2, s * 2);
          ctx.globalCompositeOperation = 'source-over';
        } else if (p.kind === 'confetti') {
          ctx.globalAlpha = Math.min(1, a * 2);
          ctx.fillStyle = ['#ff5a6a', '#ffd34a', '#6aff9a', '#6ab0ff', '#ffffff'][(p.s * 1000 | 0) % 5];
          const s = p.s * ppm;
          ctx.save(); ctx.translate(sx, sy); ctx.rotate(p.t * 8 + p.s * 50); ctx.fillRect(-s, -s * 0.4, s * 2, s * 0.8); ctx.restore();
        } else if (p.kind === 'streak') {
          ctx.globalAlpha = a * 0.6;
          ctx.strokeStyle = '#e8f4ff'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 1.2 * ppm, sy); ctx.stroke();
        } else if (p.kind === 'trail') {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = a;
          const s = p.s * ppm * (1 + p.t);
          if (p.trail === 'nordlys') { ctx.fillStyle = `hsla(${140 + Math.sin(p.hue * 0.05) * 60},90%,65%,${(a * 0.5).toFixed(2)})`; ctx.fillRect(sx - s, sy - s * 3, s * 2, s * 6); }
          else if (p.trail === 'regnbue') { ctx.fillStyle = `hsl(${p.hue},90%,65%)`; ctx.beginPath(); ctx.arc(sx, sy, s, 0, TAU); ctx.fill(); }
          else if (p.trail === 'stjerner') { ctx.drawImage(S.star, sx - s * 1.5, sy - s * 1.5, s * 3, s * 3); }
          else ctx.drawImage(S.gold, sx - s, sy - s, s * 2, s * 2);
          ctx.globalCompositeOperation = 'source-over';
        }
      }
      ctx.globalAlpha = 1;
    },

    drawRiderAll(ctx, world) {
      const r = world.r, T = world.t, ppm = this.cam.ppm, S = A();
      const eq = G.progress ? G.progress.d.equip : { sled: 'kjelke', hat: 'lue', scarf: 'rod', trail: 'none' };
      if (r.mode === 'crash' && world.crash) {
        const c = world.crash;
        this.drawShadow(ctx, T, c.sled.x, c.sled.y);
        this.drawScarf(ctx, eq);
        const [sx, sy] = this.toS(c.sled.x, c.sled.y);
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(c.sled.a); ctx.scale(ppm, ppm); this.drawSled(ctx, eq.sled); ctx.restore();
        const [bx, by] = this.toS(c.body.x, c.body.y);
        ctx.save(); ctx.translate(bx, by); ctx.rotate(c.body.a); ctx.scale(ppm, ppm); ctx.translate(0.15, 0.32); this.drawNisse(ctx, { crouch: 0.6, arms: 'out', eq, pom: this.pom.a, t: this.t, crash: true }); ctx.restore();
        return;
      }
      this.drawShadow(ctx, T, r.x, r.y);
      if (r.boost > 0) {
        const [gx, gy] = this.toS(r.x, r.y - 0.6);
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, r.boost) * 0.5;
        ctx.drawImage(S.cold, gx - 1.6 * ppm, gy - 1.6 * ppm, 3.2 * ppm, 3.2 * ppm);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
      this.drawScarf(ctx, eq);
      const [sx, sy] = this.toS(r.x, r.y);
      const wob = r.wobble > 0 ? Math.sin(this.t * 30) * 0.08 * r.wobble : 0;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(r.ang + wob); ctx.scale(ppm, ppm);
      const arms = r.mode === 'air' ? (r.spin > 1 ? 'tuck' : 'out') : 'hold';
      this.drawSled(ctx, eq.sled);
      this.drawNisse(ctx, { crouch: r.crouch, arms, eq, pom: this.pom.a, t: this.t });
      ctx.restore();
    },
    drawShadow(ctx, T, x, y) {
      const gy = T.h(x);
      if (!isFinite(gy)) return;
      const hgt = Math.max(0, gy - y);
      const a = Math.max(0, 0.35 - hgt * 0.04);
      if (a <= 0) return;
      const [sx, sy] = this.toS(x, gy);
      const w = (0.9 - Math.min(0.5, hgt * 0.05)) * this.cam.ppm;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan(T.slope(x)));
      ctx.fillStyle = `rgba(40,50,100,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(0, 0, w, w * 0.12, 0, 0, TAU); ctx.fill();
      ctx.restore();
    },
    scarfCols(id) {
      return { rod: ['#d8283a', '#f2f2f2'], svarthvit: ['#141414', '#f4f4f4'], nordlys: null, gull: ['#e8b830', '#fff0a0'] }[id] || ['#d8283a', '#f2f2f2'];
    },
    drawScarf(ctx, eq) {
      const s = this.scarf;
      if (!s) return;
      const ppm = this.cam.ppm;
      const cols = this.scarfCols(eq.scarf);
      const w = 0.17 * ppm;
      for (let i = 1; i < s.length; i++) {
        const [ax, ay] = this.toS(s[i - 1].x, s[i - 1].y), [bx, by] = this.toS(s[i].x, s[i].y);
        let col;
        if (!cols) col = `hsl(${(150 + i * 22 + this.t * 40) % 360},80%,60%)`;
        else col = eq.scarf === 'svarthvit' ? cols[i % 2] : i % 3 === 2 ? cols[1] : cols[0];
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, w * (1 - i / (s.length + 6))); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      }
      // fringe
      const e = s[s.length - 1], [ex, ey] = this.toS(e.x, e.y);
      ctx.strokeStyle = cols ? cols[0] : '#a0ffd0'; ctx.lineWidth = 1;
      for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - 0.08 * ppm, ey + (k * 0.04 + 0.03) * ppm); ctx.stroke(); }
      ctx.lineCap = 'butt';
    },

    // ---------- the sled (metres, origin at the runner under the rider, facing right) ----------
    drawSled(ctx, id) {
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (id === 'akebrett') {
        ctx.beginPath();
        ctx.moveTo(-0.72, -0.03); ctx.lineTo(0.42, -0.03); ctx.quadraticCurveTo(0.72, -0.05, 0.74, -0.36);
        ctx.lineTo(0.64, -0.36); ctx.quadraticCurveTo(0.6, -0.14, 0.42, -0.14); ctx.lineTo(-0.72, -0.14); ctx.closePath();
        const g = ctx.createLinearGradient(0, -0.36, 0, 0); g.addColorStop(0, '#5ab0ff'); g.addColorStop(1, '#1a5ac8');
        ctx.fillStyle = g; ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-0.6, -0.13, 0.9, 0.025);
        return;
      }
      if (id === 'pulk') {
        ctx.beginPath();
        ctx.moveTo(-0.8, -0.38); ctx.lineTo(0.58, -0.38); ctx.quadraticCurveTo(0.86, -0.36, 0.7, -0.1);
        ctx.quadraticCurveTo(0.6, 0, 0.3, -0.01); ctx.lineTo(-0.66, -0.01); ctx.quadraticCurveTo(-0.84, -0.05, -0.8, -0.38); ctx.closePath();
        const g = ctx.createLinearGradient(0, -0.38, 0, 0); g.addColorStop(0, '#ff8a3a'); g.addColorStop(1, '#b8401a');
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = '#ffd0a0'; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.moveTo(-0.78, -0.33); ctx.lineTo(0.62, -0.33); ctx.stroke();
        return;
      }
      const gold = id === 'slede';
      const runner = gold ? '#e8b830' : id === 'ratt' ? '#202028' : '#b02a30';
      // runner with the curl at the front
      ctx.strokeStyle = runner; ctx.lineWidth = 0.055;
      ctx.beginPath(); ctx.moveTo(-0.74, -0.02); ctx.lineTo(0.48, -0.02);
      ctx.bezierCurveTo(0.7, -0.02, 0.8, -0.2, 0.7, -0.33);
      if (gold) ctx.bezierCurveTo(0.62, -0.42, 0.52, -0.3, 0.6, -0.26);
      ctx.stroke();
      if (id === 'ratt') {
        ctx.beginPath(); ctx.moveTo(-0.76, -0.12); ctx.lineTo(0.42, -0.12); ctx.quadraticCurveTo(0.6, -0.12, 0.62, -0.3); ctx.lineTo(0.5, -0.3); ctx.lineTo(-0.7, -0.3); ctx.closePath();
        const g = ctx.createLinearGradient(0, -0.3, 0, -0.12); g.addColorStop(0, '#ff3a3a'); g.addColorStop(1, '#a01820');
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = '#202028'; ctx.lineWidth = 0.04;
        ctx.beginPath(); ctx.moveTo(0.4, -0.3); ctx.lineTo(0.46, -0.52); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0.47, -0.55, 0.04, 0.13, 0.2, 0, TAU); ctx.lineWidth = 0.035; ctx.stroke();
        return;
      }
      // struts
      ctx.strokeStyle = gold ? '#b8862a' : '#7a4a28'; ctx.lineWidth = 0.045;
      for (const x of [-0.55, -0.1, 0.32]) { ctx.beginPath(); ctx.moveTo(x, -0.04); ctx.lineTo(x + 0.03, -0.2); ctx.stroke(); }
      // seat boards
      ctx.fillStyle = gold ? '#c8283a' : '#c98a4b';
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-0.8, -0.28, 1.26, 0.085, 0.03); else ctx.rect(-0.8, -0.28, 1.26, 0.085); ctx.fill();
      ctx.fillStyle = gold ? '#e8b830' : 'rgba(90,50,20,0.45)';
      ctx.fillRect(-0.8, -0.205, 1.26, 0.015);
      if (gold) {
        ctx.beginPath(); ctx.moveTo(-0.8, -0.28); ctx.quadraticCurveTo(-0.95, -0.55, -0.72, -0.62); ctx.lineTo(-0.68, -0.28); ctx.closePath(); ctx.fillStyle = '#c8283a'; ctx.fill();
        ctx.strokeStyle = '#e8b830'; ctx.lineWidth = 0.025; ctx.stroke();
      }
      // the pull rope from the curl
      ctx.strokeStyle = 'rgba(230,220,200,0.9)'; ctx.lineWidth = 0.018;
      ctx.beginPath(); ctx.moveTo(0.7, -0.3); ctx.quadraticCurveTo(0.5, -0.32, 0.36, -0.42); ctx.stroke();
    },

    // ---------- the rider (sitting, facing right) ----------
    drawNisse(ctx, o) {
      const cr = G.clamp(o.crouch || 0, 0, 1), eq = o.eq;
      const lean = 0.18 + cr * 0.32;
      const hip = [-0.22, -0.34];
      const sh = [hip[0] + Math.sin(lean) * 0.47, hip[1] - Math.cos(lean) * 0.47];
      const head = [sh[0] + Math.sin(lean) * 0.2 + 0.03, sh[1] - Math.cos(lean) * 0.2];
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // legs (knees up, boots on the front of the sled)
      const knee = [0.14, -0.52 + cr * 0.06], foot = [0.44, -0.33];
      ctx.strokeStyle = '#3a3f5c'; ctx.lineWidth = 0.15;
      ctx.beginPath(); ctx.moveTo(hip[0] + 0.05, hip[1]); ctx.lineTo(knee[0], knee[1]); ctx.lineTo(foot[0] - 0.05, foot[1] - 0.04); ctx.stroke();
      ctx.fillStyle = '#16161e';
      ctx.beginPath(); ctx.ellipse(foot[0], foot[1] + 0.02, 0.1, 0.06, -0.2, 0, TAU); ctx.fill();
      // coat
      const nx = Math.cos(lean), ny = Math.sin(lean);
      ctx.beginPath();
      ctx.moveTo(hip[0] - 0.2 * nx - 0.02, hip[1] + 0.04);
      ctx.lineTo(hip[0] + 0.2 * nx + 0.04, hip[1] + 0.02);
      ctx.quadraticCurveTo(sh[0] + 0.2 * nx, (hip[1] + sh[1]) / 2, sh[0] + 0.12 * nx, sh[1] + 0.02);
      ctx.lineTo(sh[0] - 0.13 * nx, sh[1] + 0.05 * ny);
      ctx.quadraticCurveTo(hip[0] - 0.26 * nx, (hip[1] + sh[1]) / 2, hip[0] - 0.2 * nx - 0.02, hip[1] + 0.04);
      const cg = ctx.createLinearGradient(sh[0] - 0.2, 0, sh[0] + 0.25, 0);
      cg.addColorStop(0, '#8a1018'); cg.addColorStop(0.6, '#d42634'); cg.addColorStop(1, '#a8141e');
      ctx.fillStyle = cg; ctx.fill();
      // fur hem and belt
      ctx.strokeStyle = '#f4f2ee'; ctx.lineWidth = 0.07;
      ctx.beginPath(); ctx.moveTo(hip[0] - 0.2 * nx, hip[1] + 0.01); ctx.lineTo(hip[0] + 0.22 * nx, hip[1] - 0.01); ctx.stroke();
      const bx = hip[0] + Math.sin(lean) * 0.16, by = hip[1] - Math.cos(lean) * 0.16;
      ctx.strokeStyle = '#141418'; ctx.lineWidth = 0.05;
      ctx.beginPath(); ctx.moveTo(bx - 0.21 * nx, by - 0.21 * ny + 0.02); ctx.lineTo(bx + 0.21 * nx, by + 0.21 * ny - 0.02); ctx.stroke();
      ctx.fillStyle = '#e8c040'; ctx.fillRect(bx + 0.08 * nx - 0.035, by + 0.08 * ny - 0.03, 0.07, 0.06);
      // arm
      let hand;
      if (o.arms === 'out') hand = [sh[0] + 0.32, sh[1] - 0.22];
      else if (o.arms === 'tuck') hand = [knee[0] + 0.04, knee[1] - 0.02];
      else hand = [0.36, -0.42];
      const elbow = [(sh[0] + hand[0]) / 2 - 0.02, (sh[1] + hand[1]) / 2 + 0.1];
      ctx.strokeStyle = '#c01e2c'; ctx.lineWidth = 0.11;
      ctx.beginPath(); ctx.moveTo(sh[0] + 0.02, sh[1] + 0.06); ctx.lineTo(elbow[0], elbow[1]); ctx.lineTo(hand[0], hand[1]); ctx.stroke();
      ctx.fillStyle = '#f4f2ee'; ctx.beginPath(); ctx.arc(hand[0] - 0.02, hand[1], 0.06, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2f6a3a'; ctx.beginPath(); ctx.arc(hand[0] + 0.03, hand[1], 0.06, 0, TAU); ctx.fill();
      // head
      const [hx, hy] = head;
      ctx.fillStyle = '#f3c9a6';
      ctx.beginPath(); ctx.arc(hx, hy, 0.15, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(230,110,110,0.45)'; ctx.beginPath(); ctx.arc(hx + 0.06, hy + 0.03, 0.045, 0, TAU); ctx.fill();
      // beard
      ctx.fillStyle = '#f6f6f2';
      ctx.beginPath();
      ctx.moveTo(hx - 0.1, hy + 0.02);
      ctx.quadraticCurveTo(hx - 0.06, hy + 0.3, hx + 0.08, hy + 0.27);
      ctx.quadraticCurveTo(hx + 0.2, hy + 0.2, hx + 0.16, hy + 0.04);
      ctx.quadraticCurveTo(hx + 0.05, hy + 0.1, hx - 0.1, hy + 0.02);
      ctx.fill();
      ctx.fillStyle = '#e8907e'; ctx.beginPath(); ctx.arc(hx + 0.15, hy + 0.0, 0.04, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1a1a22'; ctx.beginPath(); ctx.arc(hx + 0.07, hy - 0.04, o.crash ? 0.012 : 0.02, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#f6f6f2'; ctx.lineWidth = 0.022; ctx.beginPath(); ctx.moveTo(hx + 0.03, hy - 0.08); ctx.lineTo(hx + 0.1, hy - 0.085); ctx.stroke();
      this.drawHat(ctx, eq.hat, hx, hy, lean, o.pom || 0, o.t || 0);
    },
    drawHat(ctx, id, hx, hy, lean, pom, t) {
      const tilt = -lean * 0.4;
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(tilt);
      if (id === 'krone') {
        ctx.fillStyle = '#e8b830';
        ctx.beginPath(); ctx.moveTo(-0.15, -0.1); ctx.lineTo(-0.15, -0.26); ctx.lineTo(-0.08, -0.18); ctx.lineTo(0, -0.3); ctx.lineTo(0.08, -0.18); ctx.lineTo(0.15, -0.26); ctx.lineTo(0.15, -0.1); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d8283a'; ctx.beginPath(); ctx.arc(0, -0.15, 0.025, 0, TAU); ctx.fill();
        ctx.restore(); return;
      }
      if (id === 'gevir') {
        ctx.fillStyle = '#7a4a2a';
        ctx.beginPath(); ctx.arc(0, -0.05, 0.155, Math.PI, TAU); ctx.fill();
        ctx.strokeStyle = '#a8784a'; ctx.lineWidth = 0.035;
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(s * 0.06, -0.17); ctx.quadraticCurveTo(s * 0.12 - 0.06, -0.34, s * 0.02 - 0.1, -0.42); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(s * 0.08 - 0.03, -0.27); ctx.lineTo(s * 0.12 + 0.02, -0.33); ctx.stroke();
        }
        ctx.fillStyle = '#e03040'; ctx.beginPath(); ctx.arc(0.16, -0.0, 0.035, 0, TAU); ctx.fill();
        ctx.restore(); return;
      }
      const cols = { lue: ['#d42634', '#f4f2ee'], marius: ['#1e2c6a', '#f4f2ee'], stjerne: ['#5a2a9a', '#ffd34a'] }[id] || ['#d42634', '#f4f2ee'];
      // cone falling back with a soft bend, the tip flops
      const tipA = -1.9 + pom * 0.9 + Math.sin(t * 2) * 0.04;
      const tx = Math.cos(tipA) * 0.42 - 0.1, ty = Math.sin(tipA) * 0.42 - 0.05;
      ctx.beginPath();
      ctx.moveTo(-0.16, -0.05);
      ctx.quadraticCurveTo(-0.14, -0.3, tx, ty);
      ctx.quadraticCurveTo(0.08, -0.26, 0.16, -0.06);
      ctx.closePath();
      ctx.fillStyle = cols[0]; ctx.fill();
      if (id === 'marius') {
        ctx.save(); ctx.clip();
        ctx.fillStyle = '#f4f2ee'; ctx.fillRect(-0.3, -0.2, 0.6, 0.05);
        ctx.fillStyle = '#d42634'; ctx.fillRect(-0.3, -0.15, 0.6, 0.03);
        ctx.fillStyle = '#f4f2ee'; for (let i = 0; i < 6; i++) ctx.fillRect(-0.16 + i * 0.06, -0.27, 0.025, 0.025);
        ctx.restore();
      }
      ctx.strokeStyle = cols[1]; ctx.lineWidth = 0.08;
      ctx.beginPath(); ctx.moveTo(-0.17, -0.06); ctx.quadraticCurveTo(0, -0.13, 0.17, -0.05); ctx.stroke();
      if (id === 'stjerne') {
        ctx.fillStyle = '#ffd34a'; G.starPath(ctx, tx, ty, 0.08, 0.035, 5, t * 2); ctx.fill();
      } else {
        ctx.fillStyle = cols[1]; ctx.beginPath(); ctx.arc(tx, ty, 0.065, 0, TAU); ctx.fill();
      }
      ctx.restore();
    },

    // ---------- the snow slide ----------
    drawAvalanche(ctx, world) {
      const av = world.av, T = world.t, S = A(), ppm = this.cam.ppm, c = this.cam;
      const left = c.x - (c.ax * G.W) / ppm;
      if (av.x < left - 4) {
        // just off screen: a rumbling glow at the left edge
        const a = G.clamp(1 - (left - av.x - 4) / 40, 0, 1) * (av.done ? 0.3 : 1);
        if (a > 0) {
          const g = ctx.createLinearGradient(0, 0, G.W * 0.2, 0);
          g.addColorStop(0, `rgba(235,242,255,${(0.75 * a).toFixed(3)})`); g.addColorStop(1, 'rgba(235,242,255,0)');
          ctx.fillStyle = g; ctx.fillRect(0, 0, G.W * 0.2, G.H);
          // tumbling snow chunks thrown ahead
          ctx.globalAlpha = a;
          for (let i = 0; i < 6; i++) { const s = (8 + hash(i, 64) * 14) * G.u, yy = G.H * (0.3 + hash(i, 65) * 0.5) + Math.sin(this.t * 4 + i) * 10; ctx.drawImage(A().puff, (Math.sin(this.t * 2 + i * 2) * 0.5 + 0.5) * 40 * G.u - s, yy - s, s * 2, s * 2); }
          ctx.globalAlpha = 1;
        }
        return;
      }
      const fade = av.done ? G.clamp(1 - (av.t - 28) / 5, 0, 1) : 1;
      for (let i = 0; i < 40; i++) {
        const x = av.x - i * 0.9 - hash(i, 61) * 1.2;
        if (x < left - 8) break;
        const gy = T.h(x);
        if (!isFinite(gy)) continue;
        const h = (hash(i, 62) * 9 + 0.5) * Math.min(1, 0.35 + i * 0.12);
        const rad = 1.4 + hash(i, 63) * 2.8 + Math.min(i, 8) * 0.15;
        const roll = this.t * 3 + i;
        const [sx, sy] = this.toS(x + Math.cos(roll) * 0.4, gy - h + Math.sin(roll) * 0.4);
        const s = rad * ppm;
        ctx.globalAlpha = 0.9 * fade;
        ctx.drawImage(S.puff, sx - s, sy - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1;
    },

    drawSnowfall(ctx) {
      const W = G.W, H = G.H, S = A();
      const n = G.lowFx() ? 70 : this.snow.length;
      for (let i = 0; i < n; i++) {
        const f = this.snow[i];
        const s = 1 + f.z * 2.4;
        ctx.globalAlpha = Math.min(1, 0.35 + f.z * 0.4);
        ctx.drawImage(S.flake, f.x * W - s, f.y * H - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1;
    },
  });
})();
