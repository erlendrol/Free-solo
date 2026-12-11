'use strict';
/* Frame rendering for the table: camera, the painted layers, lamps, moving parts, ramps, light and particles.
   MODERN: drawn straight into the device-resolution canvas with smoothing and additive glows.
   1992: drawn at one pixel per table unit into a small canvas, reduced to a fixed palette with ordered
   dithering, then scaled up with crisp pixels. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;

  const R = (G.render = {
    cam: 0,
    shake: 0,
    shakeX: 0, shakeY: 0,
    flashes: [],
    parts: [],
    snow: [],
    sleigh: null,
    aurora: 0.2,
    auroraTarget: 0.2,
    artKey: '',
    flasherT: {},

    init() {
      for (let i = 0; i < 90; i++) this.snow.push({ x: Math.random(), y: Math.random(), s: 0.02 + Math.random() * 0.05, d: Math.random() * 6.28, z: 0.4 + Math.random() * 0.8 });
    },

    // build (or rebuild) the art for the current resolution
    ensureArt() {
      const retro = G.retro();
      const s = retro ? 1 : G.zoom * G.k;
      const key = s.toFixed(3) + (retro ? 'r' : 'm');
      if (key !== this.artKey) {
        this.artKey = key;
        G.art.build(s, retro);
      }
      return G.art.built;
    },

    // ---------- effects ----------
    flash(x, y, col, dur, size) { this.flashes.push({ x, y, col: col || 'white', t: 0, dur: dur || 0.25, size: size || 1 }); if (this.flashes.length > 24) this.flashes.shift(); },
    flasher(id, dur) { this.flasherT[id] = Math.max(this.flasherT[id] || 0, dur || 0.3); },
    kick(amount) { this.shake = Math.max(this.shake, amount || 3); },
    startSleigh() { this.sleigh = { t: 0 }; },
    sparks(x, y, n, col, speed) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = (speed || 90) * (0.4 + Math.random() * 0.8);
        this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.25 + Math.random() * 0.35, col: col || '#ffe7a0', size: 0.6 + Math.random() * 0.7, kind: 'spark' });
      }
      if (this.parts.length > 400) this.parts.splice(0, this.parts.length - 400);
    },
    confetti(x, y, n) {
      const cols = ['#ff4060', '#ffd040', '#40ff9a', '#60a0ff', '#c070ff', '#ffffff'];
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 80 + Math.random() * 160;
        this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 1.4 + Math.random() * 1.2, col: cols[i % cols.length], size: 1 + Math.random() * 1.2, kind: 'confetti', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 });
      }
      if (this.parts.length > 400) this.parts.splice(0, this.parts.length - 400);
    },
    // fireworks over the town: a few bursts at random spots in the sky, staggered
    fireworks(n) {
      const cols = ['#ff5070', '#ffd040', '#60ff9a', '#70b0ff', '#d080ff', '#ffffff'];
      for (let i = 0; i < (n || 4); i++) {
        const x = 30 + Math.random() * 196, y = 40 + Math.random() * 80, col = cols[Math.floor(Math.random() * cols.length)];
        const delay = i * 0.28;
        for (let k = 0; k < 26; k++) {
          const a = (k / 26) * TAU + Math.random() * 0.2, v = 55 + Math.random() * 30;
          this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: -delay, life: 0.9 + Math.random() * 0.5, col, size: 0.9, kind: 'spark' });
        }
      }
      if (this.parts.length > 500) this.parts.splice(0, this.parts.length - 500);
    },
    puff(x, y, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = 20 + Math.random() * 50;
        this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 15, t: 0, life: 0.5 + Math.random() * 0.5, col: '#eef4ff', size: 1.2 + Math.random() * 1.5, kind: 'snow' });
      }
    },

    // ---------- camera ----------
    viewUnits() { return G.L.view.h / G.zoom; },
    updateCamera(game, dt) {
      const T = G.TABLE;
      const vh = this.viewUnits();
      if (G.debugCam != null) { this.cam = G.debugCam; return; }
      const maxCam = Math.max(0, T.H - vh);
      if (maxCam <= 0) { this.cam = (T.H - vh) / 2; return; }
      let target = maxCam;
      if (game) {
        let focus = null;
        const many = game.w.balls.length > 1;
        for (const b of game.w.balls) {
          if (many && game.w.inLane(b)) continue;
          if (!focus || b.y > focus.y) focus = b; // the lowest ball is the one that needs the flippers
        }
        if (focus) {
          const lead = G.clamp(focus.mode === 'rail' ? 0 : focus.vy * 0.16, -110, 110);
          const fy = focus.y + lead;
          target = fy - vh * 0.5;
          // the upper flippers: keep the whole town in view while the ball is up there
          const band0 = 150, band1 = 420;
          if (focus.mode === 'play' && focus.y > band0 - 20 && focus.y < band1 && vh > 200) {
            const want = Math.min(band0 - 10, focus.y - 40);
            const lo = Math.max(focus.y + 50 - vh, 0);
            target = G.clamp((band0 + band1) / 2 - vh / 2, lo, want);
          }
          // keep the flippers in view whenever the ball is in the lower part of the table
          if (fy > maxCam + vh * 0.22) target = maxCam;
          else if (fy > maxCam + vh * 0.05) target = G.lerp(fy - vh * 0.5, maxCam, (fy - maxCam - vh * 0.05) / (vh * 0.17));
          if (game.w.inLane(focus) && focus.y > T.H - 250) target = maxCam;
        }
      }
      target = G.clamp(target, 0, maxCam);
      const k = 1 - Math.exp(-dt * (5.5 + Math.abs(target - this.cam) / 45));
      this.cam += (target - this.cam) * k;
      this.cam = G.clamp(this.cam, 0, maxCam);
    },

    update(dt, game) {
      this.shake = Math.max(0, this.shake - dt * 18);
      this.shakeX = (Math.random() - 0.5) * this.shake * 0.5;
      this.shakeY = (Math.random() - 0.5) * this.shake * 0.35;
      for (const f of this.flashes) f.t += dt;
      this.flashes = this.flashes.filter((f) => f.t < f.dur);
      for (const id in this.flasherT) this.flasherT[id] = Math.max(0, this.flasherT[id] - dt);
      for (const p of this.parts) {
        p.t += dt;
        if (p.t < 0) continue;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.kind === 'confetti') { p.vy += 120 * dt; p.vx *= Math.exp(-dt * 1.5); p.vy *= Math.exp(-dt * 1.2); p.rot += p.vr * dt; }
        else if (p.kind === 'snow') { p.vx *= Math.exp(-dt * 3); p.vy *= Math.exp(-dt * 3); }
        else { p.vx *= Math.exp(-dt * 3); p.vy *= Math.exp(-dt * 3); p.vy += 25 * dt; }
      }
      this.parts = this.parts.filter((p) => p.t < p.life);
      if (this.sleigh) { this.sleigh.t += dt; if (this.sleigh.t > 4) this.sleigh = null; }
      if (game) {
        let a = 0.18 + (game.lettersLit / 7) * 0.55;
        if (game.cur) a = Math.max(a, 0.45);
        if (game.wizardLit) a = 0.75 + 0.25 * Math.sin(G.sceneTime * 4);
        if (game.mb) a = 1;
        if (game.demo) a = Math.max(a, 0.6);
        this.auroraTarget = a;
      }
      this.aurora += (this.auroraTarget - this.aurora) * Math.min(1, dt * 1.5);
      for (const s of this.snow) { s.y += s.s * dt * 0.6; s.d += dt * 0.8; s.x += Math.sin(s.d) * dt * 0.004; if (s.y > 1.05) { s.y = -0.05; s.x = Math.random(); } }
    },

    // ---------- main drawing ----------
    // view in virtual px; ctx carries the k-scale transform for the UI
    drawTable(ctx, game, view, t) {
      const A = this.ensureArt();
      if (G.retro()) {
        // render at one pixel per unit, quantise, blit
        const w = view.w, h = view.h;
        if (!this.rv || this.rv.width !== w || this.rv.height !== h) {
          const [cv, x] = G.makeCanvas(w, h, { willReadFrequently: true });
          this.rv = cv; this.rx = x;
        }
        this.drawScene(this.rx, game, 0, 0, w, h, 1, t, A);
        this.quantize(this.rx, w, h);
        ctx.drawImage(this.rv, view.x, view.y);
      } else {
        const k = G.k;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath(); ctx.rect(view.x * k, view.y * k, view.w * k, view.h * k); ctx.clip();
        this.drawScene(ctx, game, view.x * k, view.y * k, view.w * k, view.h * k, G.zoom * k, t, A);
        ctx.restore();
      }
      this.drawSnow(ctx, view);
    },

    drawScene(ctx, game, px, py, pw, ph, s, t, A) {
      const T = G.TABLE, w = game ? game.w : null;
      const retro = A.retro;
      const cam = retro ? Math.round(this.cam) : this.cam;
      const vh = ph / s;
      const ox = Math.round(px + this.shakeX * s), oy = Math.round(py + this.shakeY * s - cam * s);
      ctx.setTransform(s, 0, 0, s, ox, oy);
      ctx.imageSmoothingEnabled = !retro;
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      const y0 = cam - 12, y1 = cam + vh + 12;
      const vis = (y, m) => y + (m || 20) > y0 && y - (m || 20) < y1;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, y0, T.W, y1 - y0);
      A.base.draw(ctx, y0, y1);
      if (vis(80, 90)) this.drawAurora(ctx, t, A);
      if (this.sleigh && vis(60, 60)) this.drawSkySleigh(ctx);
      const add = (fn) => { ctx.globalCompositeOperation = 'lighter'; fn(); ctx.globalCompositeOperation = 'source-over'; };
      if (game) this.drawLamps(ctx, game, t, A, vis, add);
      if (w) {
        // presents (drop targets) and bells
        w.drops.forEach((d, i) => G.drawSpr(ctx, d.active ? A.presents[i].up : A.presents[i].down));
        w.standups.forEach((d, i) => { const sp = A.standups[i]; G.drawSpr(ctx, d.flash > 0 ? sp.hit : sp.up, d.flash > 0 ? 0 : 0, d.flash > 0 ? -0.6 : 0); });
        this.drawSpinners(ctx, w);
        for (const g of w.gates) this.drawGate(ctx, g);
        // bumpers
        const cols = ['red', 'gold', 'blue'];
        w.bumpers.forEach((b, i) => {
          if (!vis(b.y, 20)) return;
          const lit = b.flash > 0 || (game.mb && Math.floor(t * 6 + i) % 3 === 0);
          const sc = b.flash > 0 ? 1 + b.flash * 0.6 : 1;
          ctx.save(); ctx.translate(b.x, b.y); ctx.scale(sc, sc);
          G.drawSpr(ctx, A.bumper[cols[i]][lit ? 1 : 0]);
          ctx.restore();
          if (b.flash > 0) add(() => { ctx.globalAlpha = Math.min(1, b.flash * 8); this.glow(ctx, A, b.x, b.y, cols[i], 1.4); ctx.globalAlpha = 1; });
        });
        // slingshot kick
        for (const sl of w.slings) if (sl.flash > 0) this.drawSlingKick(ctx, sl, add, A);
        // snowball (captive ball) + sleigh toy
        if (vis(w.cap.y, 20)) {
          ctx.globalAlpha = 0.6; G.drawSpr(ctx, A.shadow, w.cap.x + 1.2, w.cap.y + 2); ctx.globalAlpha = 1;
          G.drawSpr(ctx, A.snowball, w.cap.x, w.cap.y);
          if (w.cap.flash > 0) add(() => { ctx.globalAlpha = w.cap.flash * 2.5; const K = T.captive; this.glow(ctx, A, K.m[0] + K.u[0] * (K.L + 5.5), K.m[1] + K.u[1] * (K.L + 5.5), 'cyan', 1.2); ctx.globalAlpha = 1; });
        }
        if (vis(w.toy.y, 20)) {
          ctx.globalAlpha = 0.35; ctx.fillStyle = '#000014'; ctx.fillRect(T.sleighToy.x0 - 12, T.sleighToy.y + 3.6, T.sleighToy.x1 - T.sleighToy.x0 + 24, 1.2); ctx.globalAlpha = 1;
          ctx.save(); ctx.translate(w.toy.x, w.toy.y); if (w.toy.v < 0) ctx.scale(-1, 1);
          G.drawSpr(ctx, A.sleigh); ctx.restore();
          if (w.toy.flash > 0) add(() => { ctx.globalAlpha = w.toy.flash * 2.5; this.glow(ctx, A, w.toy.x, w.toy.y, 'gold', 1); ctx.globalAlpha = 1; });
        }
        // balls held in the chimney / cathedral (sunk)
        for (const b of w.balls) if (b.mode === 'saucer' || b.mode === 'lock') { ctx.globalAlpha = 0.8; ctx.save(); ctx.translate(b.x, b.y); ctx.scale(0.82, 0.82); G.drawSpr(ctx, A.ball); ctx.restore(); ctx.globalAlpha = 1; }
        // locked balls waiting in the cathedral windows
        for (let i = 0; i < (game.locked || 0); i++) { ctx.save(); ctx.translate(70 + i * 8, 222); ctx.scale(0.6, 0.6); G.drawSpr(ctx, A.ball); ctx.restore(); }
        this.drawPlunger(ctx, w, A);
        // flippers: shadows, then bodies
        w.flippers.forEach((f, i) => { if (vis(f.y, 40)) this.drawFlipper(ctx, f, A.flip[i].shadow, 1.4, 2.2); });
        w.flippers.forEach((f, i) => { if (vis(f.y, 40)) this.drawFlipper(ctx, f, A.flip[i].body, 0, 0); });
        // balls on the playfield
        for (const b of w.balls) if (b.mode === 'play') this.drawBall(ctx, b, A);
      } else {
        T.flippers.forEach((f, i) => { const o = { x: f.x, y: f.y, a: f.rest, side: f.side }; this.drawFlipper(ctx, o, A.flip[i].shadow, 1.4, 2.2); this.drawFlipper(ctx, o, A.flip[i].body, 0, 0); });
      }
      // over the ball, from low to high: wires/bridge/apron, balls on them; the tram viaduct, balls on it;
      // the reindeer sleigh; balls in flight off the ski jump
      const overL = (list) => { for (const sp of list) if (sp.y < y1 && sp.y + sp.h > y0) G.drawSpr(ctx, sp); };
      const railBalls = (lvl) => { if (w) for (const b of w.balls) if (b.mode === 'rail' && (b.lvl || 1) === lvl && b.rail.kind !== 'sleigh') this.drawBall(ctx, b, A); };
      overL(A.over);
      railBalls(1);
      overL(A.over2);
      railBalls(2);
      if (w && w.sl) this.drawSleigh(ctx, w, A, t, vis);
      else if (!w) this.drawSleigh(ctx, null, A, t, vis);
      railBalls(3);
      // flasher domes and the light they throw
      for (const F of G.art.FLASHERS) {
        if (!vis(F.y, 60)) continue;
        const on = (this.flasherT[F.id] || 0) > 0;
        G.drawSpr(ctx, A.flashers[F.id][on ? 1 : 0], F.x, F.y);
        if (on) add(() => { ctx.globalAlpha = Math.min(1, this.flasherT[F.id] * 4); this.glow(ctx, A, F.x, F.y, F.col, 1.2, true); ctx.globalAlpha = 1; });
      }
      // event flashes
      add(() => {
        for (const f of this.flashes) {
          if (!vis(f.y, 60)) continue;
          const k = 1 - f.t / f.dur;
          ctx.globalAlpha = Math.min(1, k * 1.3);
          this.glow(ctx, A, f.x, f.y, f.col, 0.55 * f.size, true);
        }
        ctx.globalAlpha = 1;
      });
      this.drawParticles(ctx, add, vis);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },

    glow(ctx, A, x, y, col, size, big) {
      const sp = big ? A.bigGlow[col] || A.bigGlow.white : A.glow[col] || A.glow.white;
      const sc = size || 1;
      ctx.drawImage(sp.cv, x + sp.x * sc, y + sp.y * sc, sp.w * sc, sp.h * sc);
    },

    drawAurora(ctx, t, A) {
      const a = this.aurora;
      if (a < 0.02) return;
      // curtains rendered into a small canvas (one column per pixel, no seams), then stretched over the sky
      const AW = 256, AH = 96, X0 = 0, Y0 = 20, SX = 256 / AW, SY = 128 / AH;
      if (!this.auCv) { const [cv, x] = G.makeCanvas(AW, AH); this.auCv = cv; this.auX = x; }
      const x = this.auX, tex = A.auroraTex;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, AW, AH);
      x.globalCompositeOperation = 'lighter';
      x.imageSmoothingEnabled = true;
      for (let layer = 0; layer < 2; layer++) {
        for (let i = 0; i < AW; i++) {
          const ux = X0 + i * SX;
          const yc = 64 + layer * 14 + 16 * Math.sin(ux * 0.028 + t * 0.35 + layer * 2) + 7 * Math.sin(ux * 0.071 - t * 0.6 + layer);
          const hh = 36 + 16 * Math.sin(ux * 0.05 + t * 0.9 + layer * 3);
          const tx = (ux * 0.9 + t * (5 + layer * 3) + layer * 20) % 62;
          const fl = 0.75 + 0.25 * Math.sin(ux * 0.13 + t * 1.7 + layer * 4);
          x.globalAlpha = Math.min(1, a * (layer ? 0.4 : 0.62) * fl);
          x.drawImage(tex, tx, 0, 1, 56, i, (yc - hh * 0.75 - Y0) / SY, 1, hh / SY);
        }
      }
      x.globalAlpha = 1;
      ctx.save();
      ctx.clip(A.skyPath);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(this.auCv, X0, Y0, AW * SX, AH * SY);
      ctx.restore();
    },

    drawSkySleigh(ctx) {
      const s = this.sleigh, u = s.t / 4;
      const x = 270 - u * 320, y = 48 + Math.sin(u * 6) * 6 - u * 12;
      const f = Math.floor(s.t * 8) % 2;
      ctx.save();
      ctx.fillStyle = '#1a0c06';
      for (let i = 0; i < 2; i++) {
        const rx = x + i * 9;
        ctx.fillRect(rx, y + 1, 6, 2); ctx.fillRect(rx, y - 1, 1, 2); ctx.fillRect(rx - 1, y - 2.4, 0.8, 1.2); ctx.fillRect(rx + 1.2, y - 2.4, 0.8, 1.2);
        ctx.fillRect(rx + (f ? 1 : 0), y + 3, 0.9, 2); ctx.fillRect(rx + 4 + (f ? 0 : 1), y + 3, 0.9, 2);
      }
      ctx.fillStyle = '#ff3040'; ctx.fillRect(x - 1, y, 1, 1);
      ctx.fillStyle = '#c8a050'; ctx.fillRect(x + 6, y + 1.2, 15, 0.5);
      ctx.fillStyle = '#b01a2c'; ctx.fillRect(x + 21, y + 1, 8, 3);
      ctx.fillStyle = '#e0a83a'; ctx.fillRect(x + 20, y + 4, 10, 0.7);
      ctx.fillStyle = '#d8243a'; ctx.fillRect(x + 23, y - 2, 3, 3);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i < 10; i++) { ctx.globalAlpha = 1 - i / 10; ctx.fillStyle = i % 2 ? '#fff4c0' : '#9fe0ff'; ctx.fillRect(x + 30 + i * 4, y + 2 + Math.sin(i + s.t * 9) * 2, 0.9, 0.9); }
      ctx.restore();
    },

    drawSpinners(ctx, w) {
      G.TABLE.spinners.forEach((S, i) => this.drawSpinner(ctx, S, w.spins[i]));
    },
    drawSpinner(ctx, S, spin) {
      const c = Math.abs(Math.cos(spin.angle));
      const h = Math.max(0.6, c * 4.5);
      ctx.fillStyle = '#0b0d16'; ctx.fillRect(S.x - S.w / 2 - 1, S.y - 0.8, S.w + 2, 1.6);
      ctx.fillStyle = c > 0.5 ? '#c8d0e8' : '#8890a8'; ctx.fillRect(S.x - S.w / 2, S.y - h / 2, S.w, h);
      ctx.fillStyle = '#e0283c'; ctx.fillRect(S.x - 2.5, S.y - h / 2, 5, h);
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(S.x - S.w / 2, S.y - h / 2, S.w, Math.min(0.5, h));
    },

    drawGate(ctx, g) {
      const sw = g.swing;
      ctx.beginPath();
      ctx.moveTo(g.ax, g.ay);
      ctx.lineTo(g.bx + g.gnx * sw * 3, g.by + g.gny * sw * 3);
      ctx.lineWidth = 1.2; ctx.strokeStyle = '#0b0d16'; ctx.lineCap = 'round'; ctx.stroke();
      ctx.lineWidth = 0.7; ctx.strokeStyle = '#e8ecf8'; ctx.stroke();
    },

    drawSlingKick(ctx, s, add, A) {
      const mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
      const L = Math.hypot(s.bx - s.ax, s.by - s.ay), nx = -(s.by - s.ay) / L, ny = (s.bx - s.ax) / L;
      const sgn = nx * (120 - mx) + ny * (760 - my) > 0 ? 1 : -1;
      const b = s.flash * 14 * sgn;
      ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.quadraticCurveTo(mx + nx * b, my + ny * b, s.bx, s.by);
      ctx.lineWidth = 1.8; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      add(() => { ctx.globalAlpha = s.flash * 6; this.glow(ctx, A, mx, my, 'white', 1.2); ctx.globalAlpha = 1; });
    },

    drawPlunger(ctx, w, A) {
      const P = G.TABLE.plunger;
      const y = w.plungerY;
      ctx.fillStyle = '#0b0d16'; ctx.fillRect(P.x0 - 0.5, y - 2, P.x1 - P.x0 + 1, 4);
      ctx.fillStyle = '#e0283c'; ctx.fillRect(P.x0, y - 1.4, P.x1 - P.x0, 2.6);
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(P.x0, y - 1.4, P.x1 - P.x0, 0.6);
      ctx.fillStyle = '#c6cee6'; ctx.fillRect(P.x - 1, y + 1, 2, 880 - y);
      ctx.strokeStyle = '#8890a8'; ctx.lineWidth = 0.7;
      const len = 876 - y;
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) { const yy = y + 3 + (i * len) / 10; ctx.moveTo(P.x - 4, yy); ctx.lineTo(P.x + 4, yy + len / 20); }
      ctx.stroke();
      if (w.plungerPull > 0.01) {
        const h = w.plungerPull * 44;
        ctx.fillStyle = 'rgba(5,6,14,0.8)'; ctx.fillRect(224.5, 790, 5, 47);
        const g = ctx.createLinearGradient(0, 836, 0, 792);
        g.addColorStop(0, '#40ff9a'); g.addColorStop(0.6, '#ffd040'); g.addColorStop(1, '#ff3050');
        ctx.fillStyle = g; ctx.fillRect(225.5, 835 - h, 3, h);
      }
    },

    drawFlipper(ctx, f, sp, dx, dy) {
      const ang = Math.atan2(Math.sin(f.a), f.side * Math.cos(f.a));
      ctx.save();
      ctx.translate(f.x + dx, f.y + dy);
      ctx.rotate(ang);
      if (f.side < 0) ctx.scale(1, -1);
      G.drawSpr(ctx, sp);
      ctx.restore();
    },

    drawBall(ctx, b, A) {
      if (b.mode === 'rail' && b.z > 0.5) {
        const z = b.z, P = G.TABLE.proj;
        // soft contact shadow dropped by the height (falls on whatever lies below: playfield, bridge, viaduct)
        ctx.globalAlpha = Math.max(0.15, 0.55 - z * 0.008);
        ctx.save(); ctx.translate(b.x + P.shx + z * P.shzx, b.y + P.shy + z * P.shzy); ctx.scale(1 + z * 0.02, 1 + z * 0.02); G.drawSpr(ctx, A.shadow); ctx.restore();
        ctx.globalAlpha = 1;
        const s = 1 + z * P.ds;
        ctx.save(); ctx.translate(b.x, b.y - z * P.dy); ctx.scale(s, s); G.drawSpr(ctx, A.ball); ctx.restore();
        return;
      }
      // motion trail when fast
      const v = Math.hypot(b.vx, b.vy);
      if (v > 700 && !A.retro) {
        for (let i = 1; i <= 2; i++) { ctx.globalAlpha = 0.16 / i; G.drawSpr(ctx, A.ball, b.x - b.vx * 0.006 * i, b.y - b.vy * 0.006 * i); }
        ctx.globalAlpha = 1;
      }
      ctx.globalAlpha = 0.75; G.drawSpr(ctx, A.shadow, b.x + 1.3, b.y + 2); ctx.globalAlpha = 1;
      G.drawSpr(ctx, A.ball, b.x, b.y);
    },

    // the reindeer sleigh: parked by the moon, waiting at the tram station, or flying a ball to the chimney
    drawSleigh(ctx, w, A, t, vis) {
      const T = G.TABLE, P = T.proj;
      const o = w ? w.sl : { x: T.sleigh.home[0], y: T.sleigh.home[1] + Math.sin(t * 1.6) * 1.2, z: T.sleigh.zHome, dx: -1, dy: 0, state: 'home' };
      const sy = o.y - o.z * P.dy;
      if (!vis(sy, 40) && !vis(o.y, 40)) return;
      const sc = 0.62 + o.z / 200;
      // shadow far below: a soft elongated blob
      const shx = o.x + P.shx + o.z * P.shzx, shy = o.y + P.shy + o.z * P.shzy;
      ctx.save();
      ctx.globalAlpha = Math.max(0.12, 0.4 - o.z * 0.004);
      ctx.translate(shx - (o.dx < 0 ? 10 : -10) * sc, shy); ctx.scale(2.6 * sc * (1 + o.z * 0.01), 0.9 * sc * (1 + o.z * 0.01));
      G.drawSpr(ctx, A.shadow);
      ctx.restore();
      ctx.globalAlpha = 1;
      const flying = o.state !== 'home' && o.state !== 'ready';
      const frame = Math.floor(t * (flying ? 9 : 3)) % 2;
      const right = o.dx > 0.05;
      let ang = Math.atan2(o.dy, Math.abs(o.dx) || 1e-6);
      ang = G.clamp(ang, -0.45, 0.45);
      ctx.save();
      ctx.translate(o.x, sy);
      if (right) ctx.scale(-1, 1);
      ctx.rotate(right ? -ang : ang);
      ctx.scale(sc, sc);
      // magic sparkle trail behind the sleigh while flying
      if (flying && !A.retro) {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 1; i < 9; i++) { ctx.globalAlpha = (1 - i / 9) * 0.8; ctx.fillStyle = i % 2 ? '#fff4c0' : '#9fe0ff'; ctx.fillRect(9 + i * 3.4, 1 + Math.sin(i * 1.7 + t * 12) * 1.6, 0.9, 0.9); }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      G.drawSpr(ctx, A.sleighTeam[frame]);
      const b = o.ball;
      if (b && b.rail && b.rail.kind === 'sleigh') { ctx.save(); ctx.translate(0, -2.2); ctx.scale(0.95, 0.95); G.drawSpr(ctx, A.ball); ctx.restore(); }
      G.drawSpr(ctx, A.sleighFront);
      ctx.restore();
      // the lead reindeer's bell glints
      if (!A.retro && (o.state === 'ready' || flying)) {
        const ra = right ? -ang : ang, lx = -33.6 * sc, ly = -3.0 * sc;
        let nx = lx * Math.cos(ra) - ly * Math.sin(ra); const ny = sy + lx * Math.sin(ra) + ly * Math.cos(ra);
        nx = o.x + (right ? -nx : nx);
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 8);
        this.glow(ctx, A, nx, ny, 'gold', 0.4);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
    },

    drawParticles(ctx, add, vis) {
      if (!this.parts.length) return;
      for (const p of this.parts) {
        if (p.t < 0 || !vis(p.y, 10)) continue;
        const k = 1 - p.t / p.life;
        if (p.kind === 'confetti') {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.globalAlpha = Math.min(1, k * 2);
          ctx.fillStyle = p.col; ctx.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8 * Math.abs(Math.cos(p.rot * 1.3)) + 0.2);
          ctx.restore();
        } else if (p.kind === 'snow') {
          ctx.globalAlpha = k * 0.8; ctx.fillStyle = p.col;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.4 - k * 0.4), 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      add(() => {
        for (const p of this.parts) {
          if (p.kind !== 'spark' || p.t < 0 || !vis(p.y, 10)) continue;
          const k = 1 - p.t / p.life;
          ctx.globalAlpha = k;
          ctx.strokeStyle = p.col; ctx.lineWidth = p.size; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      });
    },

    drawSnow(ctx, view) {
      const retro = G.retro();
      ctx.save();
      ctx.beginPath(); ctx.rect(view.x, view.y, view.w, view.h); ctx.clip();
      const camShift = this.cam * G.zoom * 0.15;
      for (const s of this.snow) {
        const x = view.x + s.x * view.w;
        const y = view.y + ((((s.y * (view.h + 20) - camShift * s.z) % (view.h + 20)) + view.h + 20) % (view.h + 20)) - 10;
        if (retro) { ctx.fillStyle = s.z > 0.8 ? '#c8d8ff' : '#7f90c0'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
        else { ctx.fillStyle = `rgba(225,235,255,${0.25 + s.z * 0.45})`; ctx.beginPath(); ctx.arc(x, y, 0.25 + s.z * 0.45, 0, TAU); ctx.fill(); }
      }
      ctx.restore();
    },

    // ---------- lamps ----------
    drawLamps(ctx, game, t, A, vis, add) {
      const w = game.w;
      const blinkF = Math.floor(t * 6) % 2 === 0, blinkS = Math.floor(t * 2.5) % 2 === 0, chase = Math.floor(t * 10);
      const lit = [];
      const on = (id, a) => lit.push([id, a == null ? 1 : a]);
      const goal = game.goals().shots;
      const want = (k) => goal.indexOf(k) >= 0;
      const wiz = game.mb === 'wizard';
      const idle = (i) => (Math.floor(t * 1.2 + i * 0.7) % 7 === 0 ? 0.55 : 0);
      ['laneJ', 'laneU', 'laneL'].forEach((id, i) => {
        if (game.lanes[i]) on(id);
        else if (game.state === 'serve' && game.skillLane === i && blinkF) on(id);
        else if (want('lanes') && !blinkF) on(id);
      });
      for (let i = 0; i < 7; i++) {
        if (wiz || game.wizardLit) { if ((chase + i) % 7 < 4) on('n' + i); }
        else if (game.letters[i]) on('n' + i);
        else if (i === game.letters.indexOf(false) && blinkS) on('n' + i, 0.6);
      }
      if (wiz || (game.wizardLit && blinkF)) on('star');
      for (let i = 0; i < G.MODES.length; i++) {
        if (game.cur && game.cur.i === i) { if (blinkF) on('mode' + i); }
        else if (game.modes[i] === 2) on('mode' + i);
        else if (game.modeLit && !game.cur && G.MODES.indexOf(game.nextMode()) === i && blinkS) on('mode' + i);
      }
      const arrow = (id, shot, i) => { if (want(shot)) { if (blinkF) on(id); } else { const a = idle(i); if (a) on(id, a); } };
      arrow('skiArrow', 'ski', 0); arrow('loopArrow', 'loop', 1); arrow('bridgeArrow', 'bridge', 2); arrow('chimneyArrow', 'chimney', 3); arrow('lockArrow', 'lock', 4); arrow('snowArrow', 'snowball', 5);
      arrow('tramArrow', 'tram', 6); arrow('renArrow', 'reindeer', 2);
      if (game.mb === 'midnight') { if (game.jackpotLit.ski && blinkF) on('skiJackpot'); if (game.jackpotLit.bridge && !blinkF) on('bridgeJackpot'); if (game.jackpotLit.tram && blinkF) on('tramJackpot'); }
      for (let i = 0; i < 3; i++) { if (game.stations > i) on('stop' + i); else if (game.stations === i && blinkS && !wiz) on('stop' + i, 0.6); }
      if (game.sleighLit) { if (blinkF) on('sleighLamp'); }
      game.ren.forEach((r, i) => { if (r) on('ren' + i); else if (want('reindeer') && blinkF) on('ren' + i); });
      if (game.superLit && blinkF) on('super');
      if (game.extraBallLit) on('extraBall');
      for (let i = 0; i < 2; i++) { if (game.locked > i) on('lock' + (i + 1)); else if (game.lockLit && game.locked === i && blinkS) on('lock' + (i + 1)); }
      w.drops.forEach((d, i) => { if (!d.active) on('drop' + (i + 1)); else if (want('drops') && blinkF) on('drop' + (i + 1)); });
      game.bells.forEach((b, i) => { if (b) on('bell' + i); else if (want('bells') && blinkF) on('bell' + i); });
      if (w.kickbackLit) { on('kickback'); on('kTarget'); } else if (blinkS) on('kTarget');
      for (let k = 2; k <= 6; k++) if (game.bonusX >= k) on('x' + k);
      if (game.extraBalls > 0) on('shootAgain');
      else if (game.ballSave > 0 && (game.ballSave > 2 ? blinkS : blinkF)) on('shootAgain');
      for (const [id, roll] of [['inL', 'inL'], ['inR', 'inR'], ['ulLane', 'ulLane'], ['urLane', 'urLane']]) if (w.balls.some((b) => b.inside && b.inside.has(roll))) on(id);
      // draw: lit inserts, then additive bloom
      const L = A.lamps, byId = this.lampById || (this.lampById = Object.fromEntries(G.art.LAMPS.map((l) => [l.id, l])));
      for (const [id, a] of lit) { const sp = L[id]; if (!sp || !vis(sp.y, 20)) continue; ctx.globalAlpha = a; G.drawSpr(ctx, sp); }
      ctx.globalAlpha = 1;
      if (A.retro) return;
      add(() => {
        for (const [id, a] of lit) {
          const l = byId[id]; if (!l || !vis(l.y, 20)) continue;
          ctx.globalAlpha = 0.55 * a;
          const size = l.kind === 'rect' ? Math.max(l.w, l.h) / 14 + 0.4 : l.r / 6 + 0.35;
          this.glow(ctx, A, l.x, l.y, l.col, size);
        }
        ctx.globalAlpha = 1;
      });
    },

    // ---------- 1992: palette + ordered dithering ----------
    buildPalette() {
      const hex = ['#000000', '#05060c', '#0b1236', '#16224e', '#1a2958', '#22346a', '#2d4a8e', '#3d5c9e', '#7d92c4', '#b6c6e8', '#e8f0ff', '#ffffff',
        '#3a0a10', '#7a1220', '#d8243a', '#ff6070', '#3a2808', '#8a5a10', '#f0b83a', '#ffe8a0', '#0c3420', '#17603a', '#2a9a52', '#7fe08a', '#3cff9a',
        '#0c1a50', '#1d3aa0', '#3a6ae0', '#9cc4ff', '#5a2aa0', '#b06aff', '#40e0ff', '#3a1c0c', '#6a3a18', '#8e5426', '#c8a050',
        '#3c4258', '#7f88a6', '#c6cee6', '#4a1c16', '#a5432c', '#ff9a2a', '#606878', '#9aa0b0', '#2a2638', '#efe6cc'];
      const pal = hex.map((h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; });
      const lut = new Uint32Array(32768);
      for (let i = 0; i < 32768; i++) {
        const r = ((i >> 10) & 31) * 8.2, g = ((i >> 5) & 31) * 8.2, b = (i & 31) * 8.2;
        let best = 0, bd = 1e9;
        for (let k = 0; k < pal.length; k++) {
          const p = pal[k], dr = r - p[0], dg = g - p[1], db = b - p[2];
          const d = dr * dr * 0.35 + dg * dg * 0.45 + db * db * 0.2;
          if (d < bd) { bd = d; best = k; }
        }
        const p = pal[best];
        lut[i] = (255 << 24) | (p[2] << 16) | (p[1] << 8) | p[0];
      }
      this.lut = lut;
      this.bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => Math.round((v / 16 - 0.47) * 34));
    },
    quantize(x, w, h) {
      if (!this.lut) this.buildPalette();
      const t0 = performance.now();
      const img = x.getImageData(0, 0, w, h);
      const d = img.data, u = new Uint32Array(d.buffer), lut = this.lut, B = this.bayer;
      for (let y = 0, i = 0; y < h; y++) {
        const row = (y & 3) * 4;
        for (let xx = 0; xx < w; xx++, i++) {
          const o = i * 4, bo = B[row + (xx & 3)];
          let r = d[o] + bo, g = d[o + 1] + bo, b = d[o + 2] + bo;
          r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
          u[i] = lut[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)];
        }
      }
      x.putImageData(img, 0, 0);
      this.quantMs = performance.now() - t0;
    },

    // ---------- backglass art for the landscape side panel (painted, then cached) ----------
    makeBackglass(w, h, k, retro) {
      const s = retro ? 1 : k;
      const [cv, x] = G.makeCanvas(w * s, h * s, retro ? { willReadFrequently: true } : undefined);
      x.imageSmoothingEnabled = true;
      x.scale(s, s);
      const lin = (y0, y1, stops) => { const g = x.createLinearGradient(0, y0, 0, y1); for (const [o, c] of stops) g.addColorStop(o, c); return g; };
      const horizon = h * 0.64;
      x.fillStyle = lin(0, horizon, [[0, '#03040f'], [0.6, '#0b1440'], [1, '#1c2c68']]);
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(220,230,255,${0.3 + Math.random() * 0.7})`; x.fillRect(Math.random() * w, Math.random() * horizon * 0.8, 0.8, 0.8); }
      // aurora curtains
      x.globalCompositeOperation = 'lighter';
      for (let layer = 0; layer < 3; layer++) {
        for (let i = 0; i < w; i += 1) {
          const yc = h * (0.3 + layer * 0.05) + 14 * Math.sin(i * 0.04 + layer * 1.7) + 7 * Math.sin(i * 0.11 + layer);
          const hh = 34 + 16 * Math.sin(i * 0.06 + 2 + layer);
          const g = x.createLinearGradient(0, yc - hh, 0, yc);
          const a = (0.25 + 0.2 * Math.sin(i * 0.9 + layer)) * (layer === 1 ? 1 : 0.6);
          g.addColorStop(0, 'rgba(150,60,255,0)'); g.addColorStop(0.35, `rgba(150,60,255,${a * 0.6})`); g.addColorStop(0.75, `rgba(60,255,150,${a})`); g.addColorStop(1, 'rgba(60,255,150,0)');
          x.fillStyle = g; x.fillRect(i, yc - hh, 1.1, hh);
        }
      }
      x.globalCompositeOperation = 'source-over';
      // moon + sleigh silhouette
      const mx = w * 0.78, my = h * 0.5, mr = Math.max(8, w * 0.07);
      x.fillStyle = 'rgba(255,248,210,0.18)'; x.beginPath(); x.arc(mx, my, mr * 2.2, 0, TAU); x.fill();
      x.fillStyle = '#efe6bc'; x.beginPath(); x.arc(mx, my, mr, 0, TAU); x.fill();
      x.fillStyle = '#05060c';
      const sx = mx - mr - 4, sy = my - 1;
      for (let i = 0; i < 2; i++) { const rx = sx + i * 8; x.fillRect(rx, sy, 5, 2); x.fillRect(rx, sy - 2, 1, 2); x.fillRect(rx + 1, sy + 2, 1, 2); x.fillRect(rx + 4, sy + 2, 1, 2); }
      x.fillRect(sx + 16, sy, 9, 0.8); x.fillRect(sx + 25, sy - 1, 8, 3); x.fillRect(sx + 31, sy - 3, 2, 2); x.fillRect(sx + 24, sy + 2, 10, 0.8); x.fillRect(sx + 27, sy - 3, 3, 2);
      // mountains with the ski jump, the cathedral on the hill
      x.fillStyle = lin(horizon - 30, horizon, [[0, '#4a5d9a'], [0.1, '#25366e'], [1, '#18275a']]);
      x.beginPath(); x.moveTo(0, horizon);
      for (let i = 0; i <= w; i += 2) x.lineTo(i, horizon - 26 + 9 * Math.sin(i * 0.045 + 1) + 5 * Math.sin(i * 0.13));
      x.lineTo(w, horizon); x.closePath(); x.fill();
      x.fillStyle = '#0f1a40';
      const cxx = w * 0.3, cy = horizon - 12;
      x.fillRect(cxx - 12, cy - 8, 24, 10); x.fillRect(cxx - 14, cy - 14, 5, 16); x.fillRect(cxx + 9, cy - 14, 5, 16);
      x.beginPath(); x.moveTo(cxx - 1.5, cy - 8); x.lineTo(cxx, cy - 26); x.lineTo(cxx + 1.5, cy - 8); x.fill();
      x.fillStyle = '#ffd36a'; x.beginPath(); x.arc(cxx, cy - 3, 2, 0, TAU); x.fill();
      // river + wharf houses with reflections
      x.fillStyle = lin(horizon, h, [[0, '#0b1236'], [1, '#05081c']]); x.fillRect(0, horizon, w, h - horizon);
      const cols = ['#b02a2a', '#d8962a', '#e0dccc', '#3f6fae', '#c8b040', '#a83030', '#e8e0c8'];
      let hx = 2, i = 0;
      while (hx < w - 6) {
        const hw = 10 + ((i * 7) % 5), hh = 16 + ((i * 5) % 9), col = cols[i % cols.length], top = horizon - hh + 4;
        x.fillStyle = col; x.fillRect(hx, top, hw, hh - 2);
        x.fillStyle = 'rgba(0,0,0,0.2)'; for (let k2 = hx + 1; k2 < hx + hw; k2 += 3) x.fillRect(k2, top + 3, 0.5, hh - 5);
        x.fillStyle = '#e8f0ff'; x.beginPath(); x.moveTo(hx - 1, top + 1); x.lineTo(hx + hw / 2, top - 5); x.lineTo(hx + hw + 1, top + 1); x.closePath(); x.fill();
        for (let wy = top + 4; wy < horizon - 2; wy += 5) for (let wx = hx + 2; wx < hx + hw - 2; wx += 4) {
          const litW = G.hash2(Math.round(wx), Math.round(wy)) > 0.4;
          x.fillStyle = litW ? '#ffd36a' : '#141a36'; x.fillRect(wx, wy, 2, 2);
          if (litW) { x.fillStyle = 'rgba(255,200,100,0.25)'; x.fillRect(wx, horizon + (horizon - wy) * 0.5, 2, 6); }
        }
        x.fillStyle = '#2a1408'; for (let k2 = hx + 1; k2 < hx + hw; k2 += 4) x.fillRect(k2, horizon - 2, 1, 4);
        hx += hw + 1; i++;
      }
      // the river below: aurora and window light reflected in long soft streaks
      for (let i = 0; i < 70; i++) {
        const rx = (i * 53) % w, ry = horizon + 8 + ((i * 29) % Math.max(10, h - horizon - 14));
        x.fillStyle = i % 3 ? 'rgba(80,255,170,0.10)' : 'rgba(255,210,120,0.14)';
        x.fillRect(rx, ry, 6 + (i % 5) * 3, 0.7);
      }
      if (retro) {
        const img = x.getImageData(0, 0, w, h);
        const tmp = { getImageData: () => img, putImageData: () => {} };
        this.quantize(tmp, w, h);
        x.putImageData(img, 0, 0);
      }
      return cv;
    },
  });
})();
