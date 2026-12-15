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
  // depth of field (NISSERENNET): resolution share of the hill tiles, blur radius in tile pixels, colour filter
  // and haze laid over them (night / dawn)
  const DOF = {
    mid: { k: 0.42, blur: 2.4, fx: 'saturate(0.7) brightness(0.95)', haze0: 'rgba(52,58,120,0.26)', haze1: 'rgba(150,130,175,0.26)' },
    near: { k: 0.5, blur: 2.0, fx: 'saturate(0.8)', haze0: 'rgba(52,58,120,0.16)', haze1: 'rgba(150,130,175,0.16)' },
    far: { k: 0.5, blur: 2.2, fx: 'saturate(0.65) brightness(0.92)', haze: 'rgba(60,64,128,0.22)' },
  };
  const hasFilter = (() => { try { const c = document.createElement('canvas').getContext('2d'); if (!('filter' in c)) return false; c.filter = 'blur(2px)'; return c.filter === 'blur(2px)'; } catch (e) { return false; } })();
  // draws a picture blurred (and colour-filtered) once, when a cache is built; without canvas filters (older
  // Safari) the low resolution of the cache alone gives the softness
  function softDraw(x, src, dx, dy, dw, dh, blur, fx) {
    if (hasFilter) x.filter = 'blur(' + blur.toFixed(2) + 'px)' + (fx ? ' ' + fx : '');
    x.drawImage(src, dx, dy, dw, dh);
    if (hasFilter) x.filter = 'none';
  }
  const AUR_W = 160, AUR_H = 56, AUR_PAD = 8;
  // the ski jump at the start of NISSERENNET: slope of the natural hillside under the in-run, the deck's depth (m),
  // the K-point and the distance boards (m along the hill), floodlight masts [x from the table edge, height, aim]
  const HILL_NS = 0.42, HILL_DECK = 0.9, HILL_K = G.RACE_HILL_K || 50, HILL_BOARDS = [20, 30, 40, 50, 60, 70, 80];
  const HILL_MASTS = [[-34, 17, -0.75], [24, 19, -0.25], [62, 17, 0.55]];   // aurora texture (+ spare columns for the drift between updates)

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
      const [c, x] = G.makeCanvas(AUR_W + AUR_PAD, AUR_H);
      this.aur = { c, x, img: x.createImageData(AUR_W + AUR_PAD, AUR_H), last: -1, o: 0 };
    },
    reset(world) {
      const r = world.r;
      this.owner = world;          // who the camera and particles belong to now (the background race checks this)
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

      this.stepParts(dt);

      // scarf (verlet chain anchored at the neck) and the floppy hat tip
      this.updateScarf(dt, world);
      const acc = (r.mode === 'air' ? -r.spin * 0.6 : 0) + (world.events.some((e) => e.type === 'land') ? 6 : 0);
      this.pom.v += (-this.pom.a * 60 - this.pom.v * 6 + acc * 10) * dt;
      this.pom.a += this.pom.v * dt;
      this.pom.a = G.clamp(this.pom.a, -0.8, 0.8);

      this.stepSnow(dt);
    },
    stepParts(dt) {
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
    },
    // snowfall drifts with the camera
    stepSnow(dt) {
      const W = G.W, H = G.H, c = this.cam;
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
      this.scarfStep(this, ax, ay, Math.hypot(r.vx, r.vy), world.combo || 0, dt);
    },
    // a verlet chain anchored at (ax, ay), kept in holder.scarf
    scarfStep(holder, ax, ay, spd, combo, dt) {
      const n = 8;
      const segL = 0.11 * (1 + Math.min(combo, 12) * 0.09);
      if (!holder.scarf) { holder.scarf = []; for (let i = 0; i < n; i++) holder.scarf.push({ x: ax - i * segL, y: ay, px: ax - i * segL, py: ay }); }
      const s = holder.scarf;
      const dax = ax - s[0].x, day = ay - s[0].y;
      s[0].x = ax; s[0].y = ay; s[0].px = ax; s[0].py = ay;
      if (Math.abs(dax) + Math.abs(day) > 3) { for (let i = 1; i < n; i++) { s[i].x = ax - i * segL; s[i].y = ay; s[i].px = s[i].x; s[i].py = s[i].y; } }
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
    // Everything big and slow-changing is cached: the sky (+ stars) in one picture, the far panorama, the two hill
    // layers in tiles, the snow as a depth profile drawn in sheared strips, rock faces / ravines / snow piles / the
    // rider as sprites. A frame is then mostly textured quads and rectangles, which a mobile GPU handles without
    // the expensive path renderers (no big concave fills, no thick strokes, no shadows or filters).
    draw(ctx, world, opts) {
      opts = opts || {};
      G.art.build();
      this.checkCaches();
      const W = G.W, H = G.H, c = this.cam, T = world.t;
      const night = G.smooth((c.x - 4500) / 6000);   // 0 = deep night, 1 = dawn
      const bgOff = (c.y - c.ySlow) * c.ppm * 0.08;
      const Ls = this.layerDefs();
      // nothing behind the forest hills shows below their lowest point, and the sky (with the aurora) not below the
      // far panorama's lower ridge either (it is opaque from there down)
      const skyBottom = Math.min(H, Ls[0].low + bgOff * Ls[0].f + 3 + (this.dof ? 10 : 0));
      const S = A(), farY = this.horizon() - S.farH * 0.72 + bgOff * 0.3;
      this.drawSky(ctx, night, Math.min(skyBottom, farY + S.farH * 0.705));
      this.drawLayers(ctx, night, bgOff, Ls, skyBottom, farY);
      // the visible world range
      const x0 = c.x - (c.ax * W + 40) / c.ppm, x1 = c.x + ((1 - c.ax) * W + 40) / c.ppm;
      this.drawLaneTrees(ctx, T, x0 - 4, x1 + 4);
      if (T.hill) this.drawHillBack(ctx, T, x0, x1);
      this.drawGaps(ctx, T, x0, x1);
      this.drawGround(ctx, T, x0, x1, night);
      if (T.hill) this.drawHillFront(ctx, T, x0, x1);
      this.drawTrack(ctx);
      this.drawHouses(ctx, T, x0, x1);
      this.drawRails(ctx, T, x0, x1);
      this.drawObjects(ctx, T, x0, x1);
      this.drawParts(ctx, false);
      if (opts.drawRiders) opts.drawRiders(ctx);
      else if (!opts.noRider) this.drawRiderAll(ctx, world);
      this.drawParts(ctx, true);
      if (world.av) this.drawAvalanche(ctx, world);
      this.drawSnowfall(ctx);
      this.drawVignette(ctx);
    },
    drawVignette(ctx) {
      const v = A().vignette;
      if (v && !G.lowFx()) ctx.drawImage(v, 0, 0, G.W, G.H);
    },
    // caches that depend on the resolution and the quality step
    cacheKey: '',
    // NISSERENNET: a depth-of-field look. The far layers (sky, stars, moon, panorama, the two hill layers) are
    // painted soft, a little paler and hazier into their cached pictures; nothing is filtered per frame.
    dof: false,
    setDof(on) { this.dof = !!on; },
    checkCaches() {
      const key = G.art.key + ':' + G.quality + ':' + (this.dof ? 'dof' : '');
      if (key === this.cacheKey) return;
      this.cacheKey = key;
      this.tl = null; this.gbk = -1; this.skyKey = ''; this.ldKey = '';
      this.cs = { cliff: new WeakMap(), gap: new WeakMap(), pile: new WeakMap(), sled: new Map(), body: new Map(), hat: new Map() };
    },
    // a sprite painted in metres around an anchor, at the rider's full zoom; drawn scaled with the camera
    refScale() { return this.basePPM() * G.rs; },
    meterSprite(bx0, by0, bw, bh, paint) {
      const k = this.refScale();
      const [cv, x] = G.makeCanvas(bw * k, bh * k);
      x.setTransform(k, 0, 0, k, -bx0 * k, -by0 * k);
      paint(x);
      return { c: cv, bx0, by0, bw, bh };
    },
    blitMeter(ctx, e, sx, sy) {
      const ppm = this.cam.ppm;
      ctx.drawImage(e.c, sx + e.bx0 * ppm, sy + e.by0 * ppm, e.bw * ppm, e.bh * ppm);
    },
    // a polyline (screen px, flat arrays) as a chain of sheared rectangles: thickness h (measured vertically) centred
    // dy below the line. Neighbours share their vertical edges, so there are no gaps and no stroke tessellation.
    band(ctx, xs, ys, n, dy, h, style) {
      const rx = G.rsx, ry = G.rsy;
      ctx.fillStyle = style;
      for (let i = 0; i < n - 1; i++) {
        const xa = xs[i], dx = xs[i + 1] - xa;
        if (dx < 0.01) continue;
        const ya = ys[i], s = (ys[i + 1] - ya) / dx;
        ctx.setTransform(rx, ry * s, 0, ry, rx * xa, ry * ya);
        ctx.fillRect(0, dy - h / 2, dx, h);
      }
      G.baseT(ctx);
    },
    // a straight segment as a rotated rectangle (round ends optional)
    seg(ctx, ax, ay, bx, by, w) {
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
      if (L < 1e-3) return;
      const cs = dx / L, sn = dy / L, rx = G.rsx, ry = G.rsy;
      ctx.setTransform(rx * cs, ry * sn, -rx * sn, ry * cs, rx * ax, ry * ay);
      ctx.fillRect(0, -w / 2, L, w);
    },

    skyKey: '', skyC: null,
    drawSky(ctx, night, yMax) {
      const W = G.W, H = G.H, S = A();
      // the gradient and the star field are painted together into one cached picture (less overdraw)
      const key = W + 'x' + H + ':' + G.art.key + ':' + Math.round(night * 30) + (this.dof ? ':dof' : '');
      if (key !== this.skyKey) {
        this.skyKey = key;
        // only the upper part can ever show (the far panorama is opaque below ~0.6 H): keeps the picture small
        const k = Math.min(G.rs, 1.5), ch = Math.ceil(H * 0.7);
        const [c, x] = G.makeCanvas(W * k, ch * k);
        x.scale(k, k);
        this.skyH = ch;
        const mix = (a, b) => { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16); const f = (s) => Math.round(((pa >> s) & 255) * (1 - night) + ((pb >> s) & 255) * night); return `rgb(${f(16)},${f(8)},${f(0)})`; };
        this.skyLow = mix('#2a2a66', '#c98aa0');
        const g = x.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, mix('#03061a', '#1b2d63'));
        g.addColorStop(0.45, mix('#0e1644', '#4a5a9a'));
        g.addColorStop(0.72, mix('#2a2a66', '#c98aa0'));
        g.addColorStop(1, mix('#4a3466', '#f0b080'));
        x.fillStyle = g; x.fillRect(0, 0, W, H);
        x.globalAlpha = (1 - night * 0.85) * (this.dof ? 0.7 : 1);
        if (this.dof) softDraw(x, S.stars, 0, 0, W, H * 0.75, 1.3, 'saturate(0.8)');
        else x.drawImage(S.stars, 0, 0, W, H * 0.75);
        this.skyC = c;
      }
      const sc = this.skyC, sh = Math.min(yMax, this.skyH);
      ctx.drawImage(sc, 0, 0, sc.width, sc.height * (sh / this.skyH), 0, 0, W, sh);
      if (yMax > sh) { ctx.fillStyle = this.skyLow; ctx.fillRect(0, sh - 0.5, W, yMax - sh + 0.5); }
      // a few bright twinkling stars
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) {
        const sx = hash(i, 3) * W, sy = hash(i, 4) * H * 0.5, tw = 0.5 + 0.5 * Math.sin(this.t * (1.5 + hash(i, 5) * 2) + i);
        const s = (6 + hash(i, 6) * 8) * (0.6 + tw * 0.5);
        ctx.globalAlpha = (0.35 + tw * 0.5) * (1 - night) * (this.dof ? 0.55 : 1);
        ctx.drawImage(S.cold, sx - s, sy - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // moon
      const ms = Math.min(W, H) * 0.42;
      ctx.drawImage(this.dof ? this.moonDof() : S.moon, W * (G.portrait ? 0.74 : 0.8) - ms / 2, H * 0.15 - ms / 2 + night * H * 0.25, ms, ms);
      // aurora: a small picture re-rendered 30 times a second (15 on LOW), stretched over the sky; the drift with
      // the camera is a sub-texel offset, so it moves smoothly between updates
      const au = this.aur;
      const drift = this.cam.x * 0.144;
      if (this.t - au.last >= (G.lowFx() ? 1 / 15 : 1 / 30) - 1e-4 || this.t < au.last || drift - au.o > AUR_PAD - 1 || drift < au.o) { au.last = this.t; this.renderAurora(drift); }
      const ah = H * (G.portrait ? 0.42 : 0.6), ay = -H * 0.02;
      const f = G.clamp((yMax - ay) / ah, 0, 1);
      if (f > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (this.dof ? 0.7 : 0.95) * (1 - night * 0.8);
        ctx.drawImage(au.c, drift - au.o, 0, AUR_W, AUR_H * f, 0, ay, W, ah * f);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    },
    renderAurora(drift) {
      const au = this.aur, d = au.img.data, AW = AUR_W + AUR_PAD, AH = AUR_H, t = this.t;
      const o = Math.floor(drift);
      au.o = o;
      for (let i = 0; i < AW; i++) {
        const u = (i + o) / AUR_W;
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
          const q = (j * AW + i) * 4;
          d[q] = Math.min(255, (40 + 150 * up) * k + (70 + 120 * up2) * k2);
          d[q + 1] = Math.min(255, (235 - 150 * up) * k + (200 - 140 * up2) * k2);
          d[q + 2] = Math.min(255, (130 + 110 * up) * k + (190 + 60 * up2) * k2);
          d[q + 3] = 255;
        }
      }
      au.x.putImageData(au.img, 0, 0);
    },

    // the moon, soft
    moonDof() {
      const S = A();
      if (this.moonD && this.moonD.src === S.moon) return this.moonD.c;
      const n = Math.ceil(S.moon.width * 0.6), m = 8;
      const [c, x] = G.makeCanvas(n + 2 * m, n + 2 * m);
      softDraw(x, S.moon, m, m, n, n, 1.6, 'saturate(0.8)');
      this.moonD = { src: S.moon, c };
      return c;
    },
    // the far panorama, soft and hazy: one wide blur over all chunks (so the seams stay invisible), at half
    // resolution, cut again into chunks
    farDof() {
      const S = A();
      if (this.farD && this.farD.src === S.far) return this.farD;
      const d = DOF.far, f = d.k * S.farK;
      const w = Math.ceil(S.farW * f), h = Math.ceil(S.farH * f), M = Math.ceil(d.blur * 3) + 2;
      const [tc, t] = G.makeCanvas(w + 2 * M, h + M);
      // the panorama repeats: put its ends on both sides, and stretch the last row down
      for (const ox of [-w, 0, w]) for (const ch of S.far) t.drawImage(ch.c, M + ox + ch.x0 * f, 0, ch.w * f, h);
      t.drawImage(tc, 0, h - 1, tc.width, 1, 0, h, tc.width, M);
      const [oc, o] = G.makeCanvas(w, h);
      softDraw(o, tc, -M, 0, tc.width, tc.height, d.blur, d.fx);
      o.globalCompositeOperation = 'source-atop'; o.fillStyle = d.haze; o.fillRect(0, 0, w, h);
      const out = [], cw = 512;
      for (let x0 = 0; x0 < w; x0 += cw) {
        const ww = Math.min(cw, w - x0);
        const [cc, cx] = G.makeCanvas(ww, h);
        cx.drawImage(oc, -x0, 0);
        out.push({ c: cc, x0: x0 / f, w: ww / f });
      }
      this.farD = { src: S.far, ch: out, k: h / S.farH };
      return this.farD;
    },

    // ---------- the two hill layers, painted into tiles ----------
    ldKey: '', ld: null,
    layerDefs() {
      const W = G.W, H = G.H;
      const key = W + 'x' + H + ':' + G.portrait;
      if (key === this.ldKey) return this.ld;
      this.ldKey = key;
      const sc = H / 800, vh = G.portrait ? Math.min(H, W * 1.5) : H, hz = this.horizon();
      const mb = hz + vh * 0.24, nb = hz + vh * 0.42;
      this.ld = [
        { id: 'mid', p: 0.09, f: 0.6, sc, vh,
          crest: (lx) => mb - vh * (0.115 + 0.045 * Math.sin(lx * 0.0019 / sc) + 0.03 * Math.sin(lx * 0.0051 / sc + 1) + 0.012 * Math.sin(lx * 0.013 / sc + 2)),
          top: mb - vh * 0.202 - 48 * sc - 4, bot: mb + vh * 0.06 + 2, low: mb - vh * 0.028,
          g0: mb - vh * 0.2, g1: mb + vh * 0.06, top0: '#1c2852', bot0: '#20244e', bot1: '#3a3460',
          fog0: mb - vh * 0.12, fogSpan: vh * 0.17, fogA: 0.5 },
        { id: 'near', p: 0.22, f: 1, sc, vh,
          crest: (lx) => nb - vh * (0.14 + 0.05 * Math.sin(lx * 0.0013 / sc + 4) + 0.035 * Math.sin(lx * 0.0043 / sc) + 0.015 * Math.sin(lx * 0.011 / sc + 1)),
          top: nb - vh * 0.24 - 82 * sc - 4, bot: nb + vh * 0.08 + 2, low: nb - vh * 0.04,
          g0: nb - vh * 0.22, g1: nb + vh * 0.08, top0: '#26336a', bot0: '#262c58', bot1: '#3e3a66',
          fog0: nb - vh * 0.12, fogSpan: vh * 0.18, fogA: 0.4 },
      ];
      return this.ld;
    },
    drawLayers(ctx, night, bgOff, Ls, skyBottom, farY) {
      const W = G.W, S = A(), c = this.cam;
      const bp = this.basePPM();
      // far: the city by the fjord (its waterline sits on the horizon), cut off where the hills cover it
      const fh = G.clamp(skyBottom - farY, 0, S.farH);
      let off = (c.x * bp * 0.022 + S.farW * 0.18) % S.farW;
      if (off < 0) off += S.farW;
      const far = this.dof ? this.farDof() : { ch: S.far, k: S.farK };
      const gapH = fh >= S.farH ? skyBottom - (farY + S.farH) + (this.dof ? 12 : 0) : 0;
      if (fh > 0) {
        for (let k = -1; k <= 1; k++) {
          const dx = -off + k * S.farW;
          if (dx > W || dx + S.farW < 0) continue;
          for (const ch of far.ch) {
            const x = dx + ch.x0;
            if (x > W || x + ch.w < 0) continue;
            ctx.drawImage(ch.c, 0, 0, ch.c.width, Math.min(ch.c.height, fh * far.k), x, farY, ch.w, fh);
            // when the camera swings far up or down the panorama can end above the hills: carry its last row on
            if (gapH > 0) ctx.drawImage(ch.c, 0, ch.c.height - 1, ch.c.width, 1, x, farY + fh - 0.5, ch.w, gapH + 0.5);
          }
        }
      }
      const nf = night > 0.5 ? 1 : 0;
      const mid = Ls[0], near = Ls[1];
      const offM = c.x * bp * mid.p;
      this.drawTiles(ctx, mid, offM, bgOff * mid.f, nf);
      // the tram on its line along the hill (now and then); the line itself is in the tiles
      this.drawTram(ctx, mid, offM, bgOff * mid.f);
      this.drawTiles(ctx, near, c.x * bp * near.p, bgOff * near.f, nf);
    },
    horizon() { return G.portrait ? G.H * 0.47 : G.H * 0.54; },
    zoneOfLayer(lx, p) {
      // the scenery at a layer position belongs to where the rider is when it passes the rider's screen x
      return G.zoneAt((lx - this.anchor()[0] * G.W) / (this.basePPM() * p)).id;
    },
    // Tiles are TWP canvas pixels wide (+ 4 each side); at HIGH they are painted at the canvas' own resolution and
    // put down on whole pixels, so they come out 1:1 (crisp, and the fastest kind of copy).
    TWP: 256,
    tileStore(L, nf) {
      const tl = this.tl || (this.tl = {});
      let st = tl[L.id];
      if (!st) {
        const d = this.dof ? DOF[L.id] : null;
        const k = G.rsx * G.q().bg * (d ? d.k : 1), TWP = this.TWP;
        // with the blur: wider margins (so neighbouring tiles blur alike) and a spare strip below
        const mg = d ? Math.ceil(d.blur * 3) + 4 : 4, mv = d ? Math.ceil(d.blur * 3) + 2 : 0;
        st = tl[L.id] = { map: new Map(), pool: [], k, tw: TWP / k, mg, mv, d, cw: TWP + 2 * mg, ch: Math.ceil((L.bot - L.top) * k), nf };
      }
      if (st.nf !== nf) { for (const t of st.map.values()) st.pool.push(t); st.map.clear(); st.nf = nf; st.fill = null; }
      return st;
    },
    tile(st, L, i) {
      let t = st.map.get(i);
      if (t) return t;
      t = st.pool.pop() || document.createElement('canvas');
      if (t.width !== st.cw || t.height !== st.ch) { t.width = st.cw; t.height = st.ch; }
      this.paintTile(t.getContext('2d'), st, L, i);
      // soft tiles are paler and hazier than the plain colour below them: take that colour from the tile itself
      if (st.d && !st.fill) { const q = t.getContext('2d').getImageData(st.mg + (this.TWP >> 1), st.ch - 1, 1, 1).data; st.fill = 'rgb(' + q[0] + ',' + q[1] + ',' + q[2] + ')'; }
      st.map.set(i, t);
      st.built++;
      return t;
    },
    drawTiles(ctx, L, off, dy, nf) {
      const W = G.W, H = G.H, st = this.tileStore(L, nf), TW = st.tw;
      const i0 = Math.floor(off / TW), i1 = Math.floor((off + W) / TW);
      const k = st.k, f = G.rsx / k, rx = G.rsx, ry = G.rsy;
      const dh = st.ch * f;          // device pixels on screen (= the tile's own at HIGH)
      const y = Math.round((L.top + dy) * ry);
      st.built = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      for (let i = i0; i <= i1; i++) {
        const x = Math.round((i * TW - off) * rx);
        const x2 = Math.round(((i + 1) * TW - off) * rx);
        ctx.drawImage(this.tile(st, L, i), st.mg, 0, this.TWP, st.ch, x, y, f === 1 ? this.TWP : x2 - x, f === 1 ? st.ch : dh);
      }
      G.baseT(ctx);
      // paint the next one ahead of time, and let go of the ones that have scrolled past
      if (!st.built) this.tile(st, L, i1 + 1);
      for (const [i, t] of st.map) if (i < i0 - 1 || i > i1 + 2) { st.map.delete(i); if (st.pool.length < 3) st.pool.push(t); }
      const yb = (y + st.ch * f) / ry;
      if (yb < H) { ctx.fillStyle = st.fill || (nf ? L.bot1 : L.bot0); ctx.fillRect(0, yb - 0.5, W, H - yb + 1); }
    },
    paintTile(x0, st, L, i) {
      if (!st.d) { this.paintTileArt(x0, st, L, i, 0); return; }
      // soft: painted into a scratch canvas with a spare strip below, then blurred, paled and hazed into the tile
      const d = st.d, H2 = st.ch + st.mv;
      const tc = this.dofTmp || (this.dofTmp = document.createElement('canvas'));
      if (tc.width !== st.cw || tc.height !== H2) { tc.width = st.cw; tc.height = H2; }
      const t = tc.getContext('2d');
      this.paintTileArt(t, st, L, i, st.mv);
      x0.setTransform(1, 0, 0, 1, 0, 0);
      x0.clearRect(0, 0, st.cw, st.ch);
      softDraw(x0, tc, 0, 0, st.cw, H2, d.blur, d.fx);
      x0.globalCompositeOperation = 'source-atop';
      x0.fillStyle = st.nf ? d.haze1 : d.haze0;
      x0.fillRect(0, 0, st.cw, st.ch);
      x0.globalCompositeOperation = 'source-over';
    },
    paintTileArt(x, st, L, i, extra) {
      const TW = st.tw, k = st.k, sc = L.sc, S = A();
      const lx0 = i * TW - st.mg / k, lx1 = (i + 1) * TW + st.mg / k;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, st.cw, st.ch + extra);
      x.setTransform(k, 0, 0, k, -lx0 * k, -L.top * k);
      // the hill
      x.beginPath();
      x.moveTo(lx0 - 4, L.bot + 4 + extra / k);
      const a = Math.floor(lx0 / 8) * 8 - 8;
      for (let lx = a; lx <= lx1 + 8; lx += 8) x.lineTo(lx, L.crest(lx));
      x.lineTo(lx1 + 12, L.bot + 4 + extra / k);
      x.closePath();
      const g = x.createLinearGradient(0, L.g0, 0, L.g1);
      g.addColorStop(0, L.top0); g.addColorStop(1, st.nf ? L.bot1 : L.bot0);
      x.fillStyle = g; x.fill();
      // moonlit snow along the crest
      x.beginPath();
      for (let lx = a; lx <= lx1 + 8; lx += 8) x.lineTo(lx, L.crest(lx) + 1);
      x.strokeStyle = 'rgba(170,190,240,0.25)'; x.lineWidth = 1.5; x.stroke();
      if (L.id === 'mid') {
        // forest with cabins
        const stepM = 11 * sc;
        const i0 = Math.floor((lx0 - 60 * sc) / stepM), i1 = Math.ceil((lx1 + 60 * sc) / stepM);
        for (let j = i0; j <= i1; j++) {
          const lx = j * stepM + hash(j, 11) * stepM * 0.8;
          const zid = this.zoneOfLayer(lx, L.p);
          const dens = { fjell: 0.25, skog: 0.85, vann: 0.5, grend: 0.55, by: 0.35 }[zid] || 0.6;
          const hv = hash(j, 12);
          const gy = L.crest(lx);
          if ((zid === 'grend' || zid === 'by' || zid === 'skog') && hash(j, 15) < (zid === 'skog' ? 0.03 : 0.1)) {
            const cs = S.cabinMid[j & 1], cw = 34 * sc * (0.8 + hv * 0.4);
            x.drawImage(cs, lx - cw / 2, gy - cw * 0.62, cw, cw * 0.75);
            continue;
          }
          if (hv > dens) continue;
          const th = (22 + hash(j, 13) * 30) * sc;
          x.drawImage(S.treesMid[((j % 3) + 3) % 3], lx - th * 0.31, gy - th * 0.85, th * 0.62, th);
        }
        // the tram line along the hill where the tram runs
        x.strokeStyle = 'rgba(20,26,50,0.8)'; x.lineWidth = 1;
        x.beginPath();
        let pen = false;
        for (let lx = Math.floor(lx0 / 20) * 20 - 20; lx <= lx1 + 20; lx += 20) {
          const z = this.zoneOfLayer(lx, L.p);
          if (z === 'skog' || z === 'fjell' || z === 'grend') { const y = L.crest(lx) - 12 * sc; if (pen) x.lineTo(lx, y); else { x.moveTo(lx, y); pen = true; } } else pen = false;
        }
        x.stroke();
      } else {
        // closer hills: bigger trees, houses with lit windows and street lamps in town
        const stepN = 16 * sc;
        const j0 = Math.floor((lx0 - 120 * sc) / stepN), j1 = Math.ceil((lx1 + 120 * sc) / stepN);
        for (let j = j0; j <= j1; j++) {
          const lx = j * stepN + hash(j, 21) * stepN * 0.7;
          const zid = this.zoneOfLayer(lx, L.p);
          const gy = L.crest(lx);
          const town = zid === 'grend' || zid === 'by';
          if ((town && hash(j, 25) < 0.16) || (zid === 'skog' && hash(j, 25) < 0.025) || (zid === 'fjell' && hash(j, 25) < 0.012)) {
            const cw = 60 * sc * (0.85 + hash(j, 26) * 0.3);
            x.drawImage(S.cabinNear[j & 1], lx - cw / 2, gy - cw * 0.66, cw, cw * 0.75);
            continue;
          }
          if (town && hash(j, 27) < 0.12) { this.lamp(x, lx, gy, 40 * sc); continue; }
          const dens = { fjell: 0.3, skog: 0.75, vann: 0.45, grend: 0.4, by: 0.25 }[zid] || 0.5;
          if (hash(j, 22) > dens) continue;
          const th = (40 + hash(j, 23) * 50) * sc;
          x.drawImage(S.treesMid[(((j + 1) % 3) + 3) % 3], lx - th * 0.31, gy - th * 0.88, th * 0.62, th);
        }
      }
      // mist at the foot of the hills
      const fogCol = st.nf ? 'rgba(160,140,180,' : 'rgba(42,46,100,';
      const fg = x.createLinearGradient(0, L.fog0, 0, L.fog0 + L.fogSpan);
      fg.addColorStop(0, fogCol + '0)'); fg.addColorStop(1, fogCol + L.fogA + ')');
      x.fillStyle = fg; x.fillRect(lx0 - 2, L.fog0, lx1 - lx0 + 4, L.fogSpan + 2);
    },
    lamp(ctx, sx, gy, h) {
      ctx.strokeStyle = '#141a33'; ctx.lineWidth = Math.max(1, h * 0.04);
      ctx.beginPath(); ctx.moveTo(sx, gy); ctx.lineTo(sx, gy - h); ctx.stroke();
      const S = A();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(S.warm, sx - h * 0.35, gy - h - h * 0.35, h * 0.7, h * 0.7);
      ctx.globalCompositeOperation = 'source-over';
    },
    drawTram(ctx, L, off, dyL) {
      // a tram passes every ~36 s while the rider is up in the forest
      const zid = G.zoneAt(this.cam.x).id;
      if (zid !== 'skog' && zid !== 'fjell' && zid !== 'grend') return;
      const W = G.W, S = A(), sc = L.sc;
      const lineY = (sx) => L.crest(sx + off) + dyL + 10 * sc;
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
      const ppm = this.cam.ppm, H = G.H, rx = G.rsx, ry = G.rsy;
      for (const g of T.gaps) {
        if (g.x1 < x0 - 2 || g.x0 > x1 + 2) continue;
        const [ax, ay] = this.toS(g.x0, g.y0), [bx, by] = this.toS(g.x1, g.y1);
        const top = Math.min(ay, by);
        // the depths: one sheared rectangle hanging from the line between the two edges
        const s = (by - ay) / Math.max(1e-3, bx - ax);
        const gl = Math.max(1, Math.min(H - top, 9 * ppm));
        ctx.setTransform(rx, ry * s, 0, ry, rx * ax, ry * ay);
        const gr = ctx.createLinearGradient(0, 0, 0, gl);
        gr.addColorStop(0, '#3a4a86'); gr.addColorStop(0.35, '#16204a'); gr.addColorStop(1, '#03050f');
        ctx.fillStyle = gr;
        ctx.fillRect(-1, 0, bx - ax + 2, Math.max(4, H + 4 - top + Math.abs(by - ay)));
        G.baseT(ctx);
        // walls and icicles (cached per ravine)
        let e = this.cs.gap.get(g);
        if (!e) { e = this.gapSprite(g); this.cs.gap.set(g, e); }
        this.blitMeter(ctx, e, ax, ay);
        // mist far down
        ctx.globalAlpha = 0.25;
        const mx = (ax + bx) / 2, my = Math.min(H - 10, top + 7 * ppm);
        ctx.drawImage(A().puff, mx - (bx - ax), my - 1.5 * ppm, (bx - ax) * 2, 3 * ppm);
        ctx.globalAlpha = 1;
      }
    },
    gapSprite(g) {
      const gw = g.x1 - g.x0, gh = g.y1 - g.y0;
      return this.meterSprite(-0.8, Math.min(0, gh) - 0.1, gw + 1.6, Math.abs(gh) + 5.4, (x) => {
        const bx = gw, by = gh;
        // the far wall catches some moonlight, the near one is in shadow
        const wg = x.createLinearGradient(0, by, 0, by + 5);
        wg.addColorStop(0, 'rgba(170,200,255,0.55)'); wg.addColorStop(1, 'rgba(120,150,220,0)');
        x.beginPath(); x.moveTo(bx, by); x.lineTo(bx - 0.5, by + 1.2); x.lineTo(bx - 0.2, by + 2.6); x.lineTo(bx - 0.7, by + 5); x.lineTo(bx + 0.02, by + 5); x.closePath();
        x.fillStyle = wg; x.fill();
        const lg = x.createLinearGradient(0, 0, 0, 5);
        lg.addColorStop(0, 'rgba(20,28,70,0.9)'); lg.addColorStop(1, 'rgba(10,14,40,0)');
        x.beginPath(); x.moveTo(0, 0); x.lineTo(0.45, 1.4); x.lineTo(0.2, 3); x.lineTo(0.6, 5); x.lineTo(-0.02, 5); x.closePath();
        x.fillStyle = lg; x.fill();
        // icicles under the lip
        x.fillStyle = 'rgba(220,236,255,0.8)';
        for (let k = 0; k < 4; k++) { const ix = 0.05 + k * 0.12; x.beginPath(); x.moveTo(ix - 0.04, 0); x.lineTo(ix + 0.04, 0); x.lineTo(ix, 0.3 + (k % 2) * 0.25); x.fill(); }
      });
    },

    // The snow, drawn under each straight piece of the surface as sheared quads (no big path, no strokes):
    // 1. the base colour, a gradient anchored to the screen as before (so drops and house walls show no seam),
    //    re-expressed in each piece's sheared coordinates;
    // 2. the drifts and the soft band under the rim, which follow the surface: thin translucent quads per piece;
    // 3. the rim light on top.
    groundBands(ppm) {
      if (this.gbk === ppm) return this.gbl;
      const L = [];
      for (const [dep, wd, al] of [[2.2, 1.6, 0.06], [5.5, 2.6, 0.05], [10, 4, 0.05]]) {
        const lw = Math.max(1, 0.1 * ppm);
        L.push([(dep - wd / 2) * ppm, wd * ppm, `rgba(60,76,150,${al})`]);
        L.push([(dep - wd / 2) * ppm - lw / 2, lw, `rgba(255,255,255,${al})`]);
      }
      L.push([2, 10, 'rgba(70,90,160,0.16)']);
      this.gbk = ppm; this.gbl = L;
      return L;
    },
    drawGround(ctx, T, x0, x1, night) {
      const c = this.cam, ppm = c.ppm, H = G.H;
      const step = Math.max(0.25, 7 / ppm);
      const i0 = Math.max(0, T.pieceIndex(x0) < 0 ? 0 : T.pieceIndex(x0));
      const st = this.groundBands(ppm);
      const [, ryC] = this.toS(c.x, c.y);
      this.gb = { Y0: ryC - 60, Y1: ryC + H * 0.7, c0: night > 0.5 ? '#f4ecf0' : '#e6eeff', c1: night > 0.5 ? '#c4c0d8' : '#aebee6' };
      const xs = this.gx || (this.gx = new Float64Array(4096)), ys = this.gy || (this.gy = new Float64Array(4096));
      let n = 0;
      const flush = () => { if (n > 1) this.groundRun(ctx, xs, ys, n, st); n = 0; };
      // at the ski jump the snow lies on the natural hillside under the in-run (and on over the hilltop behind it)
      const Hh = T.hill, nat = Hh ? this.hillNat(T) : null, xn = Hh ? Hh.xt : -1e9;
      const gy = (p, x) => (x < xn ? nat(x) : G.pieceY(p, x));
      if (Hh && x0 - 1 < Hh.xTop) for (let x = Math.max(x0 - 1, Hh.xTop - 200); x < Hh.xTop && n < 4094; x += step) { const [sx, sy] = this.toS(x, nat(x)); xs[n] = sx; ys[n] = sy; n++; }
      for (let i = i0; i < T.pieces.length; i++) {
        const p = T.pieces[i];
        if (p.x0 > x1) break;
        if (p.x1 < x0) continue;
        if (p.kind === 'gap') { flush(); continue; }
        const a = Math.max(p.x0, x0 - 1), b = Math.min(p.x1, x1 + 1);
        for (let x = a; x < b && n < 4094; x += step) { const [sx, sy] = this.toS(x, gy(p, x)); xs[n] = sx; ys[n] = sy; n++; }
        const [sx, sy] = this.toS(b - 1e-6, gy(p, b - 1e-6)); xs[n] = sx; ys[n] = sy; n++;
      }
      flush();
      G.baseT(ctx);
      // rock faces at drops (cached per drop)
      for (const cl of T.cliffs) {
        if (cl.x < x0 - 2 || cl.x > x1 + 2 || cl.kind !== 'rock') continue;
        let e = this.cs.cliff.get(cl);
        if (!e) { e = this.cliffSprite(cl); this.cs.cliff.set(cl, e); }
        const [sx, sy0] = this.toS(cl.x, cl.y0);
        this.blitMeter(ctx, e, sx, sy0);
      }
      // ice on frozen lakes: glassy band with streaks and a hint of the aurora
      const rx = G.rsx, ry = G.rsy;
      for (let i = i0; i < T.pieces.length; i++) {
        const p = T.pieces[i];
        if (p.x0 > x1) break;
        if (p.surf !== 'ice' || p.x1 < x0) continue;
        const [ax, ay] = this.toS(p.x0, p.y0), [bx, by] = this.toS(p.x1, p.y1);
        const th = 0.7 * ppm, w = bx - ax, s = (by - ay) / Math.max(1e-3, w);
        ctx.setTransform(rx, ry * s, 0, ry, rx * ax, ry * ay);
        const ig = ctx.createLinearGradient(0, 0, 0, th);
        ig.addColorStop(0, 'rgba(200,240,255,0.95)'); ig.addColorStop(0.3, 'rgba(120,190,230,0.85)'); ig.addColorStop(1, 'rgba(60,110,170,0.0)');
        ctx.fillStyle = ig; ctx.fillRect(0, 0, w, th);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.35;
        ctx.drawImage(this.aur.c, 0, AUR_H * 0.2 / 1.4, AUR_W, AUR_H / 1.4, 0, 0, w, th);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, -1, w, 2);
        G.baseT(ctx);
        ctx.globalAlpha = 0.5;
        for (let k = 0; k < 6; k++) {
          const u = (w * (k + hash(k + i, 41))) / 6;
          const xa = ax + u, ya = ay + s * u + th * 0.15;
          this.seg(ctx, xa, ya, xa + th * 0.6, ya + s * th * 0.6 + th * 0.35, 1);
        }
        G.baseT(ctx);
        ctx.globalAlpha = 1;
      }
      // sparkles in the snow
      ctx.fillStyle = '#ffffff';
      const sp = 0.8, k0 = Math.floor(x0 / sp), k1 = Math.ceil(x1 / sp);
      for (let k = k0; k <= k1; k++) {
        if (hash(k, 51) > 0.35) continue;
        const x = k * sp + hash(k, 52) * sp;
        const tw = Math.sin(this.t * 2.5 + hash(k, 53) * 40);
        if (tw < 0.55) continue;
        const y = x < xn ? nat(x) : T.h(x);
        if (!isFinite(y)) continue;
        const [sx, sy] = this.toS(x, y + 0.08 + hash(k, 54) * 0.5);
        const s = (tw - 0.55) * 4;
        ctx.globalAlpha = Math.min(1, s);
        ctx.fillRect(sx - s, sy - 0.5, s * 2, 1); ctx.fillRect(sx - 0.5, sy - s, 1, s * 2);
      }
      ctx.globalAlpha = 1;
    },
    // one run of surface points (screen px): merge nearly straight stretches (within 0.3 px) into pieces, then draw
    // the pieces layer by layer (quads of the same colour in a row batch well on a GPU)
    groundRun(ctx, xs, ys, n, bands) {
      const H = G.H, rx = G.rsx, ry = G.rsy, ov = 1.2 / rx, gb = this.gb;
      const sx = this.sgX || (this.sgX = new Float64Array(2048)), sy = this.sgY || (this.sgY = new Float64Array(2048));
      const ss = this.sgS || (this.sgS = new Float64Array(2048)), sw = this.sgW || (this.sgW = new Float64Array(2048));
      const sn = this.sgN || (this.sgN = new Float64Array(2048));
      let m = 0, a = 0;
      while (a < n - 1) {
        let b = a + 1;
        if (xs[b] - xs[a] >= 0.02) {
          while (b + 1 < n && xs[b + 1] - xs[b] >= 0.02 && xs[b + 1] - xs[a] < 160) {
            const nb = b + 1, s = (ys[nb] - ys[a]) / (xs[nb] - xs[a]);
            let ok = true;
            for (let q = a + 1; q < nb; q++) if (Math.abs(ys[a] + s * (xs[q] - xs[a]) - ys[q]) > 0.3) { ok = false; break; }
            if (!ok) break;
            b = nb;
          }
        }
        const dx = xs[b] - xs[a];
        const need = H + 4 - Math.min(ys[a], ys[b]);
        if (dx >= 0.02 && need > 0 && m < 2048) { sx[m] = xs[a]; sy[m] = ys[a]; ss[m] = (ys[b] - ys[a]) / dx; sw[m] = dx; sn[m] = need; m++; }
        a = b;
      }
      // 1. base: local (u, v) -> screen (x + u, y + s u + v); the screen-anchored gradient runs along (s, 1) here
      for (let i = 0; i < m; i++) {
        const s = ss[i], ya = sy[i];
        ctx.setTransform(rx, ry * s, 0, ry, rx * sx[i], ry * ya);
        const q = 1 / (1 + s * s), A = (gb.Y0 - ya) * q, B = (gb.Y1 - ya) * q;
        const g = ctx.createLinearGradient(s * A, A, s * B, B);
        g.addColorStop(0, gb.c0); g.addColorStop(0.25, gb.c1); g.addColorStop(1, '#4a5890');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, sw[i] + ov, sn[i]);
      }
      // 2. drifts and the under-band
      for (const [v0, h, col] of bands) {
        ctx.fillStyle = col;
        for (let i = 0; i < m; i++) {
          if (v0 >= sn[i]) continue;
          ctx.setTransform(rx, ry * ss[i], 0, ry, rx * sx[i], ry * sy[i]);
          ctx.fillRect(0, v0, sw[i], Math.min(h, sn[i] - v0));
        }
      }
      // 3. rim
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      for (let i = 0; i < m; i++) {
        ctx.setTransform(rx, ry * ss[i], 0, ry, rx * sx[i], ry * sy[i]);
        ctx.fillRect(0, 0, sw[i] + ov, 1.9);
      }
    },
    cliffSprite(cl) {
      const hh = cl.y1 - cl.y0, w = Math.max(1.4, hh * 0.5);
      return this.meterSprite(-w * 1.25, -0.3, w * 1.25 + Math.max(0.4, w * 0.2) + 0.05, hh + 1.1, (x) => {
        // a rocky face that fades back into the snow behind it
        x.beginPath();
        x.moveTo(-w * 0.35, 0.25);
        x.lineTo(0.05, 0.1);
        x.lineTo(0.22, hh * 0.35);
        x.lineTo(0.08, hh * 0.7);
        x.lineTo(0.2, hh + 0.04);
        x.lineTo(-w * 1.2, hh + 0.6);
        x.closePath();
        const rg = x.createLinearGradient(-w * 1.2, 0, 0.25, 0);
        rg.addColorStop(0, 'rgba(90,104,150,0)'); rg.addColorStop(0.55, 'rgba(70,80,120,0.85)'); rg.addColorStop(1, '#7a84a8');
        x.fillStyle = rg; x.fill();
        x.strokeStyle = 'rgba(30,36,64,0.45)'; x.lineWidth = 0.05;
        for (let k = 1; k < 5; k++) { const yy = hh * k / 5; x.beginPath(); x.moveTo(-w * (0.25 + 0.12 * (k & 1)), yy + 0.2); x.lineTo(0.12, yy); x.stroke(); }
        // snow ledges on the face and a cornice at the top
        x.fillStyle = 'rgba(240,244,255,0.9)';
        for (let k = 1; k < 4; k++) { const yy = hh * (k / 4) - 0.04; x.beginPath(); x.ellipse(-w * 0.15, yy, w * 0.22, 0.08, -0.1, 0, TAU); x.fill(); }
        x.beginPath(); x.ellipse(-w * 0.2, 0.02, w * 0.38, 0.18, 0, 0, TAU); x.fillStyle = '#f4f7ff'; x.fill();
      });
    },

    // ---------- NISSERENNET: the ski jump at the start (GRANÅSEN, økt 28) ----------
    // The in-run stands on a steel scaffold over the natural hillside, which rises at HILL_NS from the knoll under the
    // take-off table (the snow is filled under that line, not under the in-run). The start arch over the bar carries the
    // name; floodlight masts, spruces and the judges' tower stand behind the hill, distance boards along the
    // landing slope. Pictures are cached; per frame only quads, rotated rectangles and blits.
    hillNat(T) {
      const H = T.hill;
      if (H.nat) return H.nat;
      const yA = T.h(H.xTop + 1e-6);
      H.nat = (x) => (x < H.xTop ? yA - 0.12 * (H.xTop - x) : Math.max(T.h(x), H.yt + H.lip - HILL_NS * (H.xt - x)));
      return H.nat;
    },
    hillPics() {
      const cs = this.cs.hill || (this.cs.hill = {});
      if (cs.arch) return cs;
      const F = "system-ui, Roboto, 'Segoe UI', Arial, sans-serif";
      const text = (x, s, px, py, size, col, ls) => {
        x.save(); x.scale(0.01, 0.01);
        x.font = '900 ' + size + 'px ' + F; x.textAlign = 'center'; x.textBaseline = 'middle';
        if (ls && 'letterSpacing' in x) x.letterSpacing = ls;
        x.fillStyle = col; x.fillText(s, px * 100, py * 100);
        x.restore();
      };
      // the start arch over the bar at the top of the in-run, with the hill's name lit up
      cs.arch = this.meterSprite(-3.2, -5.2, 6.4, 6.4, (x) => {
        for (const px of [-2.1, 2.1]) {
          x.fillStyle = '#1c2246'; x.fillRect(px - 0.16, -3.6, 0.32, 4.7);
          x.fillStyle = 'rgba(160,180,240,0.55)'; x.fillRect(px - 0.16, -3.6, 0.07, 4.7);
        }
        x.fillStyle = '#0f1430'; x.fillRect(-3.0, -4.95, 6.0, 1.4);
        x.strokeStyle = 'rgba(190,210,255,0.9)'; x.lineWidth = 0.06; x.strokeRect(-2.89, -4.84, 5.78, 1.18);
        x.save(); x.shadowColor = 'rgba(140,190,255,0.95)'; x.shadowBlur = 9;
        text(x, 'GRANÅSEN', 0, -4.22, 84, '#ffffff', '7px');
        x.restore();
        const cols = ['#ff5a6a', '#ffd34a', '#6aff9a', '#6ab0ff'];
        for (let k = 0; k < 11; k++) { x.fillStyle = cols[k % 4]; x.beginPath(); x.arc(-2.8 + k * 0.56, -4.95, 0.08, 0, TAU); x.fill(); }
      });
      // the judges' tower: a glass cabin on stilts
      cs.judges = this.meterSprite(-3, -11, 6, 11.2, (x) => {
        x.fillStyle = '#161c3a';
        x.fillRect(-1.9, -6.6, 0.3, 6.8); x.fillRect(1.6, -6.6, 0.3, 6.8);
        x.strokeStyle = 'rgba(30,38,74,0.9)'; x.lineWidth = 0.12;
        x.beginPath(); x.moveTo(-1.75, -6.4); x.lineTo(1.75, -3.3); x.moveTo(1.75, -6.4); x.lineTo(-1.75, -3.3);
        x.moveTo(-1.75, -3.1); x.lineTo(1.75, 0); x.moveTo(1.75, -3.1); x.lineTo(-1.75, 0); x.stroke();
        x.fillStyle = '#2a2444'; x.fillRect(-2.6, -10.2, 5.2, 3.8);
        const gg = x.createLinearGradient(0, -9.8, 0, -7.6);
        gg.addColorStop(0, '#ffe2a0'); gg.addColorStop(1, '#f0a85a');
        x.fillStyle = gg; x.fillRect(-2.35, -9.8, 4.7, 2.0);
        x.fillStyle = 'rgba(60,40,40,0.55)';
        for (let k = 1; k < 5; k++) x.fillRect(-2.35 + k * 0.94, -9.8, 0.06, 2.0);
        // five heads behind the glass
        x.fillStyle = 'rgba(40,28,40,0.75)';
        for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(-1.9 + k * 0.94, -8.15, 0.2, 0, TAU); x.fill(); x.fillRect(-2.15 + k * 0.94, -8.0, 0.5, 0.25); }
        x.fillStyle = '#1c1830'; x.fillRect(-2.9, -10.55, 5.8, 0.4);
        x.fillStyle = '#f4f7ff'; x.beginPath(); x.moveTo(-3.0, -10.5); x.quadraticCurveTo(0, -11.0, 3.0, -10.5); x.closePath(); x.fill();
        x.fillRect(-3.0, -10.55, 6.0, 0.12);
      });
      // the distance boards along the landing slope (the red one at the K-point)
      cs.boards = {};
      for (const d of HILL_BOARDS) {
        const k = d === HILL_K;
        cs.boards[d] = this.meterSprite(-0.8, -1.45, 1.6, 1.5, (x) => {
          x.fillStyle = '#141a33'; x.fillRect(-0.05, -0.8, 0.1, 0.85);
          x.fillStyle = k ? '#d42634' : '#2350c8'; x.fillRect(-0.72, -1.4, 1.44, 0.72);
          x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 0.05; x.strokeRect(-0.66, -1.34, 1.32, 0.6);
          text(x, k ? 'K ' + d : String(d), 0, -1.03, k ? 40 : 46, '#ffffff');
        });
      }
      // a floodlight's cold glow and its cone (small pictures, drawn scaled)
      {
        const [c, x] = G.makeCanvas(64, 64);
        const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(235,245,255,1)'); g.addColorStop(0.25, 'rgba(190,215,255,0.5)'); g.addColorStop(1, 'rgba(150,180,255,0)');
        x.fillStyle = g; x.fillRect(0, 0, 64, 64);
        cs.glow = c;
      }
      {
        const [c, x] = G.makeCanvas(64, 128);
        const g = x.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0, 'rgba(210,228,255,0.55)'); g.addColorStop(1, 'rgba(210,228,255,0)');
        x.fillStyle = g;
        x.beginPath(); x.moveTo(29, 0); x.lineTo(35, 0); x.lineTo(64, 128); x.lineTo(0, 128); x.closePath(); x.fill();
        cs.cone = c;
      }
      return cs;
    },
    // behind the snow: spruces, floodlight masts and the judges' tower
    drawHillBack(ctx, T, x0, x1) {
      const H = T.hill;
      if (x1 < H.xTop - 160 || x0 > H.x1 + 60) return;
      const S = A(), ppm = this.cam.ppm, nat = this.hillNat(T), cs = this.hillPics();
      const gy = (x) => (x < H.xt ? nat(x) : T.h(x));
      const step = 2.4;
      const i0 = Math.floor(Math.max(x0 - 4, H.xTop - 160) / step), i1 = Math.ceil(Math.min(x1 + 4, H.x1 + 60) / step);
      for (let i = i0; i <= i1; i++) {
        const x = i * step + hash(i, 62) * step;
        const land = x > H.xt - 2 && x < H.xl + 24;          // fewer and further back along the landing slope
        if (hash(i, 61) > (land ? 0.3 : 0.55)) continue;
        const depth = (land ? 3.8 : 0.5) + hash(i, 63) * 2.6;
        const th = (4 + hash(i, 64) * 5) * (1 - depth * 0.06);
        const [sx, sy] = this.toS(x, gy(x) + depth);
        const hp = th * ppm;
        ctx.drawImage(S.trees[i & 3], sx - hp * 0.31, sy - hp, hp * 0.62, hp);
      }
      // the judges' tower beside the landing slope
      {
        const jx = H.xAt(62);
        if (jx > x0 - 8 && jx < x1 + 8) { const [sx, sy] = this.toS(jx, T.h(jx) + 3.2); this.blitMeter(ctx, cs.judges, sx, sy); }
      }
      // floodlight masts: a pole, a bar of lamps, a glow and a faint cone towards the hill
      for (const [mx, mh, aim] of HILL_MASTS) {
        const x = H.xt + mx;
        if (x < x0 - 30 || x > x1 + 30) continue;
        const [sx, sy] = this.toS(x, gy(x) + 2.4);
        const top = sy - mh * ppm;
        ctx.fillStyle = '#151a36';
        ctx.fillRect(sx - 0.13 * ppm, top, 0.26 * ppm, sy - top);
        ctx.fillRect(sx - 1.0 * ppm, top - 0.35 * ppm, 2.0 * ppm, 0.7 * ppm);
        ctx.globalCompositeOperation = 'lighter';
        ctx.save();
        ctx.translate(sx, top); ctx.rotate(aim);
        ctx.globalAlpha = 0.22;
        ctx.drawImage(cs.cone, -5 * ppm, 0, 10 * ppm, 20 * ppm);
        ctx.restore();
        ctx.globalAlpha = 1;
        for (let k = 0; k < 4; k++) { const lx = sx + (-0.75 + k * 0.5) * ppm, s = 0.9 * ppm; ctx.drawImage(cs.glow, lx - s / 2, top - s / 2, s, s); }
        const g = 5 * ppm;
        ctx.globalAlpha = 0.5; ctx.drawImage(cs.glow, sx - g / 2, top - g / 2, g, g); ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    },
    // in front of the snow: the scaffold, the in-run with its side wall and lamps, the table, the start arch and the
    // distance boards
    drawHillFront(ctx, T, x0, x1) {
      const H = T.hill;
      if (x1 < H.xTop - 12 || x0 > H.x1 + 4) return;
      const S = A(), ppm = this.cam.ppm, nat = this.hillNat(T), cs = this.hillPics();
      const D = HILL_DECK;
      const a = Math.max(x0 - 2, H.xTop), b = Math.min(x1 + 2, H.xt);
      if (a < b) {
        // the scaffold: legs every 5 m from the deck down into the snow, braced crosswise
        ctx.fillStyle = '#1a2044';
        const k0 = Math.floor((a - H.xTop) / 5) - 1, k1 = Math.ceil((b - H.xTop) / 5) + 1;
        const legs = [];
        for (let k = Math.max(0, k0); k <= k1; k++) {
          const x = H.xTop + 2 + k * 5;
          if (x > H.xt - 1) break;
          const yd = T.h(x) + D, yn = nat(x) + 0.5;
          legs.push(yn - yd > 0.7 ? [x, yd, yn] : null);
        }
        for (const L of legs) {
          if (!L) continue;
          const [sx, sa] = this.toS(L[0], L[1]), [, sb] = this.toS(L[0], L[2]);
          this.seg(ctx, sx, sa, sx, sb, 0.3 * ppm);
        }
        ctx.fillStyle = 'rgba(38,48,94,0.95)';
        for (let i = 0; i + 1 < legs.length; i++) {
          const P = legs[i], Q = legs[i + 1];
          if (!P || !Q) continue;
          const lv = Math.max(P[2] - P[1], Q[2] - Q[1]) > 5.5 ? 2 : 1;
          const [px] = this.toS(P[0], 0), [qx] = this.toS(Q[0], 0);
          for (let j = 0; j < lv; j++) {
            const f0 = j / lv, f1 = (j + 1) / lv;
            const pa = this.toS(P[0], P[1] + (P[2] - P[1] - 0.5) * f0)[1], pb = this.toS(P[0], P[1] + (P[2] - P[1] - 0.5) * f1)[1];
            const qa = this.toS(Q[0], Q[1] + (Q[2] - Q[1] - 0.5) * f0)[1], qb = this.toS(Q[0], Q[1] + (Q[2] - Q[1] - 0.5) * f1)[1];
            this.seg(ctx, px, pa, qx, qb, 0.1 * ppm);
            this.seg(ctx, px, pb, qx, qa, 0.1 * ppm);
            if (j > 0) this.seg(ctx, px, pa, qx, qa, 0.12 * ppm);
          }
        }
        G.baseT(ctx);
        // the take-off table: a concrete block from the deck down to the knoll
        if (b > H.xt - 12) {
          const xa = Math.max(a, H.xt - 10);
          ctx.beginPath();
          let [sx, sy] = this.toS(xa, nat(xa));
          ctx.moveTo(sx, sy);
          for (let x = xa; x < H.xt; x += 1) { [sx, sy] = this.toS(x, T.h(x)); ctx.lineTo(sx, sy); }
          [sx, sy] = this.toS(H.xt, H.yt); ctx.lineTo(sx, sy);
          [sx, sy] = this.toS(H.xt, H.yt + H.lip); ctx.lineTo(sx, sy);
          ctx.closePath();
          ctx.fillStyle = '#4c5480'; ctx.fill();
          const [ex, ey] = this.toS(H.xt, H.yt);
          ctx.fillStyle = '#8a94c0'; ctx.fillRect(ex - 0.28 * ppm, ey, 0.28 * ppm, H.lip * ppm);
          ctx.fillStyle = '#d42634'; ctx.fillRect(ex - 0.5 * ppm, ey - 0.06 * ppm, 0.5 * ppm, 0.22 * ppm);
        }
        // the deck along the in-run: structure, girder line, snow; the side wall and its rail behind the track
        const xs = this.hX || (this.hX = new Float64Array(1024)), ys = this.hY || (this.hY = new Float64Array(1024));
        const step = Math.max(0.25, 7 / ppm);
        let n = 0;
        for (let x = a; x < b && n < 1022; x += step) { const [sx, sy] = this.toS(x, T.h(x)); xs[n] = sx; ys[n] = sy; n++; }
        { const [sx, sy] = this.toS(b - 1e-6, T.h(b - 1e-6)); xs[n] = sx; ys[n] = sy; n++; }
        if (n > 1) {
          this.band(ctx, xs, ys, n, -0.42 * ppm, 0.84 * ppm, 'rgba(52,62,116,0.5)');
          this.band(ctx, xs, ys, n, -0.86 * ppm, 0.1 * ppm, 'rgba(200,214,255,0.85)');
          this.band(ctx, xs, ys, n, (D / 2) * ppm, D * ppm, '#252d56');
          this.band(ctx, xs, ys, n, 0.36 * ppm, 0.08 * ppm, 'rgba(120,140,214,0.75)');
          this.band(ctx, xs, ys, n, 0.08 * ppm, 0.18 * ppm, '#f4f7ff');
        }
        // posts in the side wall, and lamps on every third
        ctx.fillStyle = 'rgba(200,214,255,0.7)';
        const p0 = Math.ceil(a / 3), p1 = Math.floor(b / 3);
        for (let p = p0; p <= p1; p++) {
          const x = p * 3, [sx, sy] = this.toS(x, T.h(x));
          ctx.fillRect(sx - 0.05 * ppm, sy - 0.9 * ppm, 0.1 * ppm, 0.9 * ppm);
        }
        ctx.globalCompositeOperation = 'lighter';
        for (let p = Math.ceil(p0 / 3) * 3; p <= p1; p += 3) {
          const [sx, sy] = this.toS(p * 3, T.h(p * 3)), s = 1.3 * ppm;
          ctx.drawImage(S.warm, sx - s / 2, sy - 0.95 * ppm - s / 2, s, s);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      // the start arch over the bar
      { const ax = H.xs + 1.2; if (ax > x0 - 5 && ax < x1 + 5) { const [sx, sy] = this.toS(ax, T.h(ax)); this.blitMeter(ctx, cs.arch, sx, sy); } }
      // distance lines across the landing slope (seen edge-on: a stroke down into the snow) and the boards
      for (const d of HILL_BOARDS) {
        const x = H.xAt(d);
        if (x < x0 - 2 || x > x1 + 2) continue;
        const [sx, sy] = this.toS(x, T.h(x));
        ctx.fillStyle = d === HILL_K ? 'rgba(212,38,52,0.45)' : 'rgba(40,80,200,0.3)';
        ctx.fillRect(sx - 0.07 * ppm, sy + 0.12 * ppm, 0.14 * ppm, 1.4 * ppm);
        this.blitMeter(ctx, cs.boards[d], sx, sy + 0.05 * ppm);
      }
    },

    drawTrack(ctx) {
      const tr = this.track;
      if (tr.length < 2) return;
      const xs = this.trX || (this.trX = new Float64Array(512)), ys = this.trY || (this.trY = new Float64Array(512));
      const w = Math.max(1, this.cam.ppm * 0.05), col = 'rgba(120,140,200,0.35)';
      let n = 0;
      for (const p of tr) {
        if (p.br) { if (n > 1) this.band(ctx, xs, ys, n, 0, w, col); n = 0; continue; }
        if (n >= 510) continue;
        const [sx, sy] = this.toS(p.x, p.y + 0.05);
        xs[n] = sx; ys[n] = sy; n++;
      }
      if (n > 1) this.band(ctx, xs, ys, n, 0, w, col);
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
      const xs = this.rX || (this.rX = new Float64Array(256)), ys = this.rY || (this.rY = new Float64Array(256));
      const line = (pts, dy, h, col) => {
        let n = 0;
        for (const p of pts) { if (n >= 255) break; const [sx, sy] = this.toS(p[0], p[1]); xs[n] = sx; ys[n] = sy; n++; }
        this.band(ctx, xs, ys, n, dy, h, col);
        return n;
      };
      const cap = (n, r, col) => { ctx.fillStyle = col; for (const i of [0, n - 1]) { ctx.beginPath(); ctx.arc(xs[i], ys[i], r, 0, TAU); ctx.fill(); } };
      for (const rl of T.rails) {
        if (rl.x1 < x0 || rl.x0 > x1) continue;
        const pts = rl.pts;
        if (rl.kind === 'fence') {
          // posts down to the snow, then the rails
          const pw = Math.max(2, 0.12 * ppm);
          ctx.fillStyle = '#5a3a26';
          for (let x = pts[1][0]; x <= rl.x1; x += 1.7) {
            const [sx, sy] = this.toS(x, G.railY(rl, x)), [, gy] = this.toS(x, T.h(x) + 0.1);
            if (gy > sy) ctx.fillRect(sx - pw / 2, sy, pw, gy - sy);
          }
          let n = 0;
          for (let x = pts[1][0] + 0.4; x <= rl.x1 && n < 255; x += 0.5) { const [sx, sy] = this.toS(x, G.railY(rl, x) + 0.42); xs[n] = sx; ys[n] = sy; n++; }
          this.band(ctx, xs, ys, n, 0, Math.max(2, 0.07 * ppm), '#6e4a30');
          const tw = Math.max(3, 0.13 * ppm);
          n = line(pts, 0.05 * ppm, tw, '#8a5c3a');
          for (let i = 0; i < n; i++) ys[i] += 0.05 * ppm;
          cap(n, tw / 2, '#8a5c3a');
          line(pts, -0.02 * ppm, Math.max(2, 0.07 * ppm), '#f4f8ff');
        } else {
          // garland between two lamp posts
          for (const x of [rl.x0, rl.x1]) {
            const gy = T.h(x), top = G.railY(rl, x);
            const [sx, sy] = this.toS(x, gy), [, ty] = this.toS(x, top - 0.6);
            const pw = Math.max(2, 0.12 * ppm);
            ctx.fillStyle = '#1a2036'; ctx.fillRect(sx - pw / 2, ty, pw, sy - ty);
            ctx.fillRect(sx - 0.18 * ppm, ty - 0.35 * ppm, 0.36 * ppm, 0.4 * ppm);
            ctx.fillStyle = '#ffe2a0'; ctx.fillRect(sx - 0.12 * ppm, ty - 0.28 * ppm, 0.24 * ppm, 0.26 * ppm);
            ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(S.warm, sx - 1.6 * ppm, ty - 1.7 * ppm, 3.2 * ppm, 3.2 * ppm);
            ctx.globalCompositeOperation = 'source-over';
          }
          const tw = Math.max(3, 0.16 * ppm);
          const n = line(pts, 0, tw, '#2a5a36');
          cap(n, tw / 2, '#2a5a36');
          line(pts, -0.06 * ppm, Math.max(1, 0.05 * ppm), 'rgba(240,248,255,0.9)');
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
        }
      }
    },

    drawObjects(ctx, T, x0, x1) {
      const ppm = this.cam.ppm, S = A(), t = this.t;
      // snow piles (the drift is cached, the little red flag waves)
      for (const pl of T.piles) {
        if (pl.x < x0 - 3 || pl.x > x1 + 3) continue;
        let e = this.cs.pile.get(pl);
        if (!e) { e = this.pileSprite(pl, T); this.cs.pile.set(pl, e); }
        const [cx, cy] = this.toS(pl.x, pl.y - pl.h);
        this.blitMeter(ctx, e, cx, cy);
        const lw = Math.max(1, 0.04 * ppm);
        ctx.fillStyle = '#3a2a20'; ctx.fillRect(cx + 0.2 * ppm - lw / 2, cy - 0.9 * ppm, lw, 0.9 * ppm);
        ctx.fillStyle = '#e03040';
        const fw = Math.sin(t * 6 + pl.id) * 0.06;
        ctx.beginPath(); ctx.moveTo(cx + 0.2 * ppm, cy - 0.9 * ppm); ctx.lineTo(cx + (0.55 + fw) * ppm, cy - 0.78 * ppm); ctx.lineTo(cx + 0.2 * ppm, cy - 0.64 * ppm); ctx.fill();
      }
      // rocks and logs
      for (const k of T.rocks) {
        if (k.x1 < x0 - 2 || k.x0 > x1 + 2) continue;
        const w = (k.x1 - k.x0) * 1.12, hh = k.base - k.top;
        const [sx, sy] = this.toS(k.x - w / 2, k.top - hh * 0.08);
        const spr = k.kind === 'log' ? S.log : k.kind === 'ice' ? S.ice : S.rocks[k.id % 3];
        ctx.drawImage(spr, sx, sy, w * ppm, hh * 1.2 * ppm);
      }
      // pickups
      const rx = G.rsx, ry = G.rsy;
      for (const it of T.items) {
        if (it.taken || it.x < x0 - 1 || it.x > x1 + 1) continue;
        const bob = Math.sin(t * 3 + it.id) * 0.08;
        const [sx, sy] = this.toS(it.x, it.y + bob);
        if (it.kind === 'star') {
          const s = 0.95 * ppm * (1 + Math.sin(t * 5 + it.id * 0.7) * 0.06);
          ctx.drawImage(S.star, sx - s, sy - s, s * 2, s * 2);
        } else {
          const s = 0.85 * ppm, a = Math.sin(t * 2 + it.id) * 0.12, cs = Math.cos(a), sn = Math.sin(a);
          ctx.setTransform(rx * cs, ry * sn, -rx * sn, ry * cs, rx * sx, ry * sy);
          ctx.drawImage(S.present[it.c % S.present.length], -s, -s, s * 2, s * 2);
          G.baseT(ctx);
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
    pileSprite(pl, T) {
      const w = pl.w * 1.35, h = pl.h, cy0 = pl.y - h;
      const ay = T.h(pl.x - w) + 0.05 - cy0, by = T.h(pl.x + w) + 0.05 - cy0;
      const lw = 1 / this.basePPM();
      return this.meterSprite(-w - 0.1, -0.25, 2 * w + 0.2, Math.max(ay, by) + 0.4, (x) => {
        const ax = -w, bx = w;
        x.beginPath(); x.moveTo(ax, ay);
        x.bezierCurveTo(ax * 0.6, 0, ax * 0.3, -0.12, 0, -0.1);
        x.bezierCurveTo(bx * 0.3, -0.12, bx * 0.6, 0, bx, by);
        x.closePath();
        const g = x.createLinearGradient(0, 0, 0, Math.max(ay, by));
        g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#b8c8ee');
        x.fillStyle = g; x.fill();
        x.strokeStyle = 'rgba(150,170,220,0.6)'; x.lineWidth = lw; x.stroke();
      });
    },

    drawParts(ctx, front) {
      const ppm = this.cam.ppm, S = A(), rx = G.rsx, ry = G.rsy;
      // two passes so the blend mode changes once: normal particles, then the additive glints, sparks and trails
      for (let pass = 0; pass < 2; pass++) {
        if (pass === 1) ctx.globalCompositeOperation = 'lighter';
        for (const p of this.parts) {
          const kd = p.kind;
          const isFront = kd === 'glint' || kd === 'confetti' || kd === 'spark' || kd === 'streak' || kd === 'trail';
          if (isFront !== front) continue;
          if ((kd === 'glint' || kd === 'spark' || kd === 'trail') !== (pass === 1)) continue;
          const [sx, sy] = this.toS(p.x, p.y);
          const a = 1 - p.t / p.life;
          if (kd === 'snow') {
            const s = p.s * ppm * 2;
            ctx.globalAlpha = Math.min(1, a * 1.4);
            ctx.drawImage(S.flake, sx - s, sy - s, s * 2, s * 2);
          } else if (kd === 'smoke') {
            const s = p.s * ppm;
            ctx.globalAlpha = 0.22 * a * Math.min(1, p.t * 2);
            ctx.drawImage(S.puff, sx - s, sy - s, s * 2, s * 2);
          } else if (kd === 'glint' || kd === 'spark') {
            ctx.globalAlpha = a;
            const s = p.s * ppm * (kd === 'spark' ? 1 : 1.6);
            ctx.drawImage(p.col === '#ffd34a' || kd === 'spark' ? S.gold : S.warm, sx - s, sy - s, s * 2, s * 2);
          } else if (kd === 'confetti') {
            ctx.globalAlpha = Math.min(1, a * 2);
            ctx.fillStyle = ['#ff5a6a', '#ffd34a', '#6aff9a', '#6ab0ff', '#ffffff'][(p.s * 1000 | 0) % 5];
            const s = p.s * ppm, ang = p.t * 8 + p.s * 50, cs = Math.cos(ang), sn = Math.sin(ang);
            ctx.setTransform(rx * cs, ry * sn, -rx * sn, ry * cs, rx * sx, ry * sy);
            ctx.fillRect(-s, -s * 0.4, s * 2, s * 0.8);
            G.baseT(ctx);
          } else if (kd === 'streak') {
            ctx.globalAlpha = a * 0.6;
            ctx.fillStyle = '#e8f4ff';
            ctx.fillRect(sx - 1.2 * ppm, sy - 0.75, 1.2 * ppm, 1.5);
          } else if (kd === 'trail') {
            ctx.globalAlpha = a;
            const s = p.s * ppm * (1 + p.t);
            if (p.trail === 'nordlys') { ctx.fillStyle = `hsla(${140 + Math.sin(p.hue * 0.05) * 60},90%,65%,${(a * 0.5).toFixed(2)})`; ctx.fillRect(sx - s, sy - s * 3, s * 2, s * 6); }
            else if (p.trail === 'regnbue') { ctx.fillStyle = `hsl(${p.hue},90%,65%)`; ctx.beginPath(); ctx.arc(sx, sy, s, 0, TAU); ctx.fill(); }
            else if (p.trail === 'stjerner') { ctx.drawImage(S.star, sx - s * 1.5, sy - s * 1.5, s * 3, s * 3); }
            else ctx.drawImage(S.gold, sx - s, sy - s, s * 2, s * 2);
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    },

    // ---------- the rider: sled, body and hat are cached sprites (the pose is quantised finely), the scarf is
    // drawn with quads and dots. drawSled/drawNisse stay vector for the menus. ----------
    riderPart(kind, key, bx0, by0, bw, bh, paint) {
      const m = this.cs[kind];
      let e = m.get(key);
      if (e) { m.delete(key); m.set(key, e); return e; }      // least recently used goes first
      e = this.meterSprite(bx0, by0, bw, bh, paint);
      m.set(key, e);
      if (m.size > (kind === 'body' ? 120 : 40)) m.delete(m.keys().next().value);      // (four coats in a race)
      return e;
    },
    // draw a metre sprite with a transform: screen point (sx, sy), rotation a, then a local offset (ox, oy)/rotation b
    rsc: 1,          // extra scale for the next rider parts (NISSERENNET draws the nisser in different sizes)
    blitRot(ctx, e, sx, sy, a, ox, oy, b) {
      const ppm = this.cam.ppm * this.rsc, rx = G.rsx, ry = G.rsy;
      const ca = Math.cos(a), sa = Math.sin(a);
      // M = base * T(sx,sy) * R(a) * S(ppm) * T(ox,oy) * R(b)
      const px = sx + ppm * (ox * ca - oy * sa), py = sy + ppm * (ox * sa + oy * ca);
      const c = Math.cos(a + b) * ppm, s = Math.sin(a + b) * ppm;
      ctx.setTransform(rx * c, ry * s, -rx * s, ry * c, rx * px, ry * py);
      ctx.drawImage(e.c, e.bx0, e.by0, e.bw, e.bh);
    },
    sledPart(id, sc) {
      sc = sc || 1;
      return this.riderPart('sled', id + '|' + sc, -1.0 * sc, -0.78 * sc, 1.95 * sc, 0.88 * sc, (x) => { x.scale(sc, sc); this.drawSled(x, id); });
    },
    bodyPart(crouch, arms, crash, coat) {
      const q = Math.round(G.clamp(crouch, 0, 1) * 12) / 12;
      return [q, this.riderPart('body', q + '|' + arms + '|' + (crash ? 1 : 0) + '|' + (coat || 'rod'), -0.68, -1.32, 1.45, 1.24, (x) => this.drawBody(x, { crouch: q, arms, crash, coat }))];
    },
    hatPart(id, pom, t) {
      const fixed = id === 'krone' || id === 'gevir';
      const tipA = fixed ? 0 : Math.round((-1.9 + pom * 0.9 + Math.sin(t * 2) * 0.04) / 0.025) * 0.025;
      const rot = id === 'stjerne' ? Math.round(((t * 2) % (TAU / 5)) / (TAU / 50)) * (TAU / 50) : 0;
      return this.riderPart('hat', id + '|' + tipA.toFixed(3) + '|' + rot.toFixed(2), -0.64, -0.64, 0.98, 0.78, (x) => this.drawHatShape(x, id, tipA, rot));
    },
    headPos(crouch) {
      const lean = 0.18 + crouch * 0.32;
      const sh = [-0.22 + Math.sin(lean) * 0.47, -0.34 - Math.cos(lean) * 0.47];
      return [sh[0] + Math.sin(lean) * 0.2 + 0.03, sh[1] - Math.cos(lean) * 0.2, lean];
    },
    drawRiderSprites(ctx, sx, sy, a, crouch, arms, eq, crash, ox, oy, pomA) {
      const [q, body] = this.bodyPart(crouch, arms, crash, eq.coat);
      this.blitRot(ctx, body, sx, sy, a, ox, oy, 0);
      const [hx, hy, lean] = this.headPos(q);
      this.blitRot(ctx, this.hatPart(eq.hat, pomA == null ? this.pom.a : pomA, this.t), sx, sy, a, ox + hx, oy + hy, -lean * 0.4);
    },
    drawRiderAll(ctx, world) {
      const r = world.r, T = world.t, ppm = this.cam.ppm, S = A();
      const eq = G.progress ? G.progress.d.equip : { sled: 'kjelke', hat: 'lue', scarf: 'rod', trail: 'none' };
      if (r.mode === 'crash' && world.crash) {
        const c = world.crash;
        this.drawShadow(ctx, T, c.sled.x, c.sled.y);
        this.drawScarf(ctx, eq);
        const [sx, sy] = this.toS(c.sled.x, c.sled.y);
        this.blitRot(ctx, this.sledPart(eq.sled), sx, sy, c.sled.a, 0, 0, 0);
        const [bx, by] = this.toS(c.body.x, c.body.y);
        this.drawRiderSprites(ctx, bx, by, c.body.a, 0.6, 'out', eq, true, 0.15, 0.32);
        G.baseT(ctx);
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
      const arms = r.mode === 'air' ? (r.spin > 1 ? 'tuck' : 'out') : 'hold';
      this.blitRot(ctx, this.sledPart(eq.sled), sx, sy, r.ang + wob, 0, 0, 0);
      this.drawRiderSprites(ctx, sx, sy, r.ang + wob, r.crouch, arms, eq, false, 0, 0);
      G.baseT(ctx);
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
      return { rod: ['#d8283a', '#f2f2f2'], svarthvit: ['#141414', '#f4f4f4'], nordlys: null, gull: ['#e8b830', '#fff0a0'], bla: ['#2f74e8', '#f2f2f2'], gronn: ['#2eae5c', '#f2f2f2'] }[id] || ['#d8283a', '#f2f2f2'];
    },
    drawScarf(ctx, eq) { this.drawScarfChain(ctx, this.scarf, eq.scarf); },
    drawScarfChain(ctx, s, scarfId) {
      if (!s) return;
      const ppm = this.cam.ppm;
      const eq = { scarf: scarfId };
      const cols = this.scarfCols(eq.scarf);
      const w = 0.17 * ppm;
      let px, py;
      for (let i = 1; i < s.length; i++) {
        const [ax, ay] = i === 1 ? this.toS(s[0].x, s[0].y) : [px, py];
        const [bx, by] = this.toS(s[i].x, s[i].y);
        px = bx; py = by;
        let col;
        if (!cols) col = `hsl(${(150 + i * 22 + this.t * 40) % 360},80%,60%)`;
        else col = eq.scarf === 'svarthvit' ? cols[i % 2] : i % 3 === 2 ? cols[1] : cols[0];
        const lw = Math.max(1.5, w * (1 - i / (s.length + 6)));
        // a quad with round ends, like a stroke with round caps
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(ax, ay, lw / 2, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(bx, by, lw / 2, 0, TAU); ctx.fill();
        this.seg(ctx, ax, ay, bx, by, lw);
        G.baseT(ctx);
      }
      // fringe
      ctx.fillStyle = cols ? cols[0] : '#a0ffd0';
      for (let k = -1; k <= 1; k++) this.seg(ctx, px, py, px - 0.08 * ppm, py + (k * 0.04 + 0.03) * ppm, 1);
      G.baseT(ctx);
    },

    // ---------- the sled (metres, origin at the runner under the rider, facing right) ----------
    drawSled(ctx, id) {
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (id === 'rumpe') {
        // a small round plastic seat with a rope handle at the front
        ctx.beginPath(); ctx.ellipse(0, -0.075, 0.42, 0.08, 0, 0, TAU);
        const g = ctx.createLinearGradient(0, -0.16, 0, 0); g.addColorStop(0, '#ffa64a'); g.addColorStop(1, '#c8461a');
        ctx.fillStyle = g; ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-0.06, -0.115, 0.26, 0.022, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#7a2a10'; ctx.lineWidth = 0.035;
        ctx.beginPath(); ctx.moveTo(0.33, -0.12); ctx.quadraticCurveTo(0.52, -0.32, 0.3, -0.33); ctx.stroke();
        return;
      }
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
      const [hx, hy, lean] = this.drawBody(ctx, o);
      this.drawHat(ctx, o.eq.hat, hx, hy, lean, o.pom || 0, o.t || 0);
    },
    // the coat (dark edge, middle, other edge, sleeve): red, or the colour of the nisse's seat in NISSERENNET
    // (o.coat, or o.eq.coat), so the four are told apart by more than the hat and scarf
    COATS: {
      rod: ['#8a1018', '#d42634', '#a8141e', '#c01e2c'],
      bla: ['#0f2c78', '#3a80f2', '#1c4cb0', '#2c66d4'],
      gronn: ['#0b5a26', '#2fc064', '#15883e', '#22a050'],
      gull: ['#9a6406', '#ffc72c', '#c88a0e', '#e8a818'],
    },
    // everything but the hat; returns the head centre and the lean
    drawBody(ctx, o) {
      const CO = this.COATS[o.coat || (o.eq && o.eq.coat)] || this.COATS.rod;
      const cr = G.clamp(o.crouch || 0, 0, 1);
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
      cg.addColorStop(0, CO[0]); cg.addColorStop(0.6, CO[1]); cg.addColorStop(1, CO[2]);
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
      ctx.strokeStyle = CO[3]; ctx.lineWidth = 0.11;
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
      return [hx, hy, lean];
    },
    drawHat(ctx, id, hx, hy, lean, pom, t) {
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(-lean * 0.4);
      this.drawHatShape(ctx, id, -1.9 + pom * 0.9 + Math.sin(t * 2) * 0.04, t * 2);
      ctx.restore();
    },
    // the hat around the head centre: cone falling back with a soft bend (tip angle tipA), or a crown / antlers
    drawHatShape(ctx, id, tipA, starRot) {
      ctx.save();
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
      const cols = { lue: ['#d42634', '#f4f2ee'], marius: ['#1e2c6a', '#f4f2ee'], stjerne: ['#5a2a9a', '#ffd34a'], lue_b: ['#2f6ad8', '#f4f2ee'], lue_g: ['#24a052', '#f4f2ee'], lue_y: ['#e8b42a', '#fff8e0'] }[id] || ['#d42634', '#f4f2ee'];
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
        ctx.fillStyle = '#ffd34a'; G.starPath(ctx, tx, ty, 0.08, 0.035, 5, starRot); ctx.fill();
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
      const N = G.lowFx() ? 26 : 40;
      for (let i = 0; i < N; i++) {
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
