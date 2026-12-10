'use strict';
/* Frame rendering for the table: camera, dynamic elements, ramp layer, effects, side panels. */
(function () {
  const G = window.G;

  const R = (G.render = {
    cam: 0,
    shake: 0,
    shakeX: 0,
    flashes: [],
    snow: [],
    smoke: [],
    sleigh: null,
    aurora: 0.15,   // current aurora strength (0..1)
    auroraTarget: 0.15,
    lampBlink: {},

    init() {
      G.art.build();
      this.buildRampLayer();
      this.buildAurora();
      this.buildGlows();
      for (let i = 0; i < 70; i++) this.snow.push({ x: Math.random() * 300, y: Math.random() * 700, s: 6 + Math.random() * 16, d: Math.random() * 6.28, c: Math.random() < 0.3 ? 1 : 0 });
    },

    // ---------- pre-rendered layers ----------
    buildRampLayer() {
      const T = G.TABLE, p = new G.Pix(256, 640), C = G.C;
      const out = C(G.PAL.out), snow = C(G.PAL.snow), snow2 = C(G.PAL.snow2), track = C('#7d92c4'), red = C(G.PAL.red2), blue = C(G.PAL.blue2);
      // in-run: from the entrance (y 300) up to the take-off (y 210)
      const y0 = 302, y1 = 208, cx = 63;
      p.fill(cx - 18, y1 - 2, cx + 18, y0 + 1, (x, y) => {
        const k = (y - y1) / (y0 - y1);
        const half = 9 + k * 6;
        const d = Math.abs(x + 0.5 - cx);
        if (d > half + 2) return null;
        if (d > half) return (y >> 1) % 2 ? red : C('#f0f0f0'); // side rails
        if (Math.abs(d - 3) < 0.7) return track;  // ski tracks
        return G.hash2(x, y) > 0.85 ? snow2 : snow;
      });
      // take-off table edge
      p.rect(cx - 9, y1 - 1, 18, 2, blue);
      p.outline(out, (v) => v >>> 24 === 255, false);
      p.text('HS140', cx - 9, 280, C('#3a4a8a'), true);
      // wire ramp: two rails with ties at an even spacing along the whole path
      const wire = T.ramp.wire;
      const m2 = C('#e8ecf8'), m1 = C('#8890a8');
      const W = new G.World(T);
      const len = W.rampWire.len;
      const at = (sv) => { const q = W.pathPoint(W.rampWire, sv); const L = Math.hypot(q[2], q[3]) || 1; return [q[0], q[1], -q[3] / L, q[2] / L]; };
      for (let sv = 0; sv < len; sv += 1) {
        const [x, y, nx, ny] = at(sv), [x2, y2, nx2, ny2] = at(Math.min(len, sv + 1));
        for (const o of [-3.5, 3.5]) p.capsule(x + nx * o, y + ny * o, x2 + nx2 * o, y2 + ny2 * o, 1.4, out);
      }
      for (let sv = 6; sv < len - 4; sv += 13) {
        const [x, y, nx, ny] = at(sv);
        p.capsule(x - nx * 4.5, y - ny * 4.5, x + nx * 4.5, y + ny * 4.5, 0.8, m1);
      }
      for (let sv = 0; sv < len; sv += 1) {
        const [x, y, nx, ny] = at(sv), [x2, y2, nx2, ny2] = at(Math.min(len, sv + 1));
        for (const o of [-3.5, 3.5]) p.capsule(x + nx * o, y + ny * o, x2 + nx2 * o, y2 + ny2 * o, 0.6, m2);
      }
      // landing funnel
      p.disc(wire[0][0], wire[0][1], 6, out); p.disc(wire[0][0], wire[0][1], 5, C('#5a6278')); p.disc(wire[0][0], wire[0][1], 3, C('#2a2e3c'));
      this.rampLayer = p.toCanvas();
    },

    buildAurora() {
      // a curtain texture: vertical streaks fading upwards, green with violet tops
      const w = 64, h = 56, p = new G.Pix(w, h), C = G.C;
      const g1 = C('#3cff9a'), g2 = C('#18b870'), g3 = C('#0e6a50'), v1 = C('#b06aff'), v2 = C('#5a2aa0');
      p.fill(0, 0, w, h, (x, y) => {
        const streak = 0.55 + 0.45 * Math.sin(x * 0.9 + Math.sin(x * 0.31) * 2);
        const k = (y / h) * streak; // 0 top .. 1 bottom
        const b = G.BAYER[(y & 3) * 4 + (x & 3)];
        if (k < 0.12) return k * 6 > b ? v2 : null;
        if (k < 0.3) return (k - 0.12) * 5 > b ? v1 : v2;
        if (k < 0.55) return (k - 0.3) * 4 > b ? g2 : g3;
        if (k < 0.85) return (k - 0.55) * 3.3 > b ? g1 : g2;
        return y > h - 3 ? (b > 0.5 ? g1 : null) : g1;
      });
      this.auroraTex = p.toCanvas();
      // sky clip path (inside the arch, above the far ridge)
      const T = G.TABLE;
      const path = new Path2D();
      const arc = T.top;
      path.moveTo(arc[0][0], arc[0][1]);
      for (const q of arc) path.lineTo(q[0], q[1]);
      for (let x = 248; x >= 8; x -= 4) path.lineTo(x, 128 + 10 * Math.sin(x * 0.045 + 0.7) + 6 * Math.sin(x * 0.12 + 2.1) + 3 * Math.sin(x * 0.31) + 1);
      path.closePath();
      this.skyPath = path;
    },

    buildGlows() {
      this.glow = {};
      for (const [name, hex] of [['white', '#ffffff'], ['gold', '#ffc040'], ['green', '#40ff9a'], ['red', '#ff4060'], ['blue', '#60a0ff']]) {
        const r = 22, p = new G.Pix(r * 2, r * 2), c = G.C(hex);
        p.fill(0, 0, r * 2, r * 2, (x, y) => {
          const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
          return d < 1 && (1 - d) * (1 - d) * 1.3 > G.BAYER[(y & 3) * 4 + (x & 3)] ? c : null;
        });
        this.glow[name] = p.toCanvas();
      }
    },

    // ---------- effects ----------
    flash(x, y, col, dur, size) { this.flashes.push({ x, y, col: col || 'white', t: 0, dur: dur || 0.25, size: size || 1 }); if (this.flashes.length > 24) this.flashes.shift(); },
    kick(amount) { this.shake = Math.max(this.shake, amount || 3); },
    startSleigh() { this.sleigh = { t: 0 }; },

    // ---------- camera ----------
    updateCamera(game, dt, vh) {
      const T = G.TABLE;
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
          // keep the flippers in view whenever the ball is in the lower part of the table
          if (fy > maxCam + vh * 0.22) target = maxCam;
          else if (fy > maxCam + vh * 0.05) target = G.lerp(fy - vh * 0.5, maxCam, (fy - maxCam - vh * 0.05) / (vh * 0.17));
          if (game.w.inLane(focus) && focus.y > 450) target = maxCam;
        }
      }
      target = G.clamp(target, 0, maxCam);
      const k = 1 - Math.exp(-dt * (5.5 + Math.abs(target - this.cam) / 45));
      this.cam += (target - this.cam) * k;
      this.cam = G.clamp(this.cam, 0, maxCam);
    },

    update(dt, game) {
      this.shake = Math.max(0, this.shake - dt * 18);
      for (const f of this.flashes) f.t += dt;
      this.flashes = this.flashes.filter((f) => f.t < f.dur);
      if (this.sleigh) { this.sleigh.t += dt; if (this.sleigh.t > 4) this.sleigh = null; }
      if (game) {
        let a = 0.12 + (game.letters / 7) * 0.55;
        if (game.letters >= 7 && !game.multiball) a = 0.75 + 0.25 * Math.sin(G.sceneTime * 4);
        if (game.multiball) a = 1;
        if (game.demo) a = Math.max(a, 0.55);
        this.auroraTarget = a;
      }
      this.aurora += (this.auroraTarget - this.aurora) * Math.min(1, dt * 1.5);
      for (const s of this.snow) {
        s.y += s.s * dt;
        s.d += dt * 0.8;
        s.x += Math.sin(s.d) * dt * 4;
        if (s.y > 700) { s.y = -4; s.x = Math.random() * 300; }
      }
    },

    // ---------- main table drawing ----------
    drawTable(ctx, game, view, t) {
      const T = G.TABLE, A = G.art;
      const vx = view.x, vy = view.y, vw = view.w, vh = view.h;
      const sx = Math.round((Math.random() - 0.5) * this.shake), sy = Math.round((Math.random() - 0.5) * this.shake * 0.6);
      const cam = Math.round(this.cam);
      ctx.save();
      ctx.beginPath(); ctx.rect(vx, vy, vw, vh); ctx.clip();
      ctx.translate(vx + sx, vy - cam + sy);
      const y0 = Math.max(0, cam - 8), y1 = Math.min(T.H, cam + vh + 8);
      ctx.drawImage(A.table, 0, y0, 256, y1 - y0, 0, y0, 256, y1 - y0);
      const vis = (y, m) => y + (m || 20) > cam && y - (m || 20) < cam + vh;

      // aurora in the sky
      if (vis(80, 80)) this.drawAurora(ctx, t);
      if (this.sleigh && vis(50, 60)) this.drawSleigh(ctx);

      const w = game ? game.w : null;
      // lamps
      if (game && vis(400, 400)) this.drawLamps(ctx, game, t);
      if (w) {
        // house windows = delivered presents
        const n = game.presents;
        A.windows.forEach((win, i) => {
          if (i < n || (game.multiball && Math.floor(t * 4 + i) % 2 === 0)) { ctx.fillStyle = '#ffd36a'; ctx.fillRect(win.x, win.y, win.w, win.h); ctx.fillStyle = '#fff4c0'; ctx.fillRect(win.x, win.y, 2, 1); }
        });
        // drop targets
        w.drops.forEach((d, i) => { const s = d.active ? A.presents[i].up : A.presents[i].down; ctx.drawImage(s.cv, s.x, s.y); });
        // standups
        w.standups.forEach((d, i) => { const s = d.flash > 0 ? A.standups[i].hit : A.standups[i].up; ctx.drawImage(s.cv, s.x, s.y); });
        // spinner
        this.drawSpinner(ctx, w);
        // gates
        for (const g of w.gates) this.drawGate(ctx, g);
        // bumpers
        const cols = ['red', 'gold', 'blue'];
        w.bumpers.forEach((b, i) => {
          const lit = b.flash > 0 || (game.multiball && Math.floor(t * 6 + i) % 3 === 0);
          ctx.drawImage(A.bumper[cols[i]][lit ? 1 : 0], Math.round(b.x - 14), Math.round(b.y - 14));
          if (b.flash > 0) ctx.drawImage(this.glow.white, Math.round(b.x - 22), Math.round(b.y - 22));
        });
        // slingshot rubber flash
        for (const s of w.slings) {
          ctx.strokeStyle = s.flash > 0 ? '#ffffff' : '#d8d8e8';
          this.pixLine(ctx, s.ax, s.ay, s.bx, s.by, s.flash > 0 ? '#ffffff' : '#c8c8d8', s.flash > 0 ? 2 : 1, s.flash > 0 ? 1.5 : 0, s);
        }
        // saucer ball (sunk)
        if (w.saucer.ball) {
          ctx.globalAlpha = 0.85;
          ctx.drawImage(A.ball, Math.round(w.saucer.x - 5.5), Math.round(w.saucer.y - 5.5));
          ctx.globalAlpha = 1;
        }
        // plunger
        this.drawPlunger(ctx, w, game);
        // flippers
        for (const f of w.flippers) this.drawFlipper(ctx, f);
        // balls on the playfield
        for (const b of w.balls) if (b.mode === 'play') this.drawBall(ctx, b);
      } else {
        // static flippers for the title backdrop
        for (const f of G.TABLE.flippers) this.drawFlipper(ctx, { x: f.x, y: f.y, a: G.TABLE.flipRest, side: f.side });
      }
      // apron over the drain
      if (vis(625, 30)) ctx.drawImage(A.apron, 0, 612, 256, 28, 0, 612, 256, 28);
      // ramp layer + balls on the ramp
      ctx.drawImage(this.rampLayer, 0, y0, 256, y1 - y0, 0, y0, 256, y1 - y0);
      if (w) for (const b of w.balls) if (b.mode === 'rail') this.drawBall(ctx, b);
      // flashers
      for (const f of this.flashes) {
        const k = 1 - f.t / f.dur;
        ctx.globalAlpha = Math.min(1, k * 1.2);
        const gl = this.glow[f.col] || this.glow.white;
        const s = 44 * f.size;
        ctx.drawImage(gl, Math.round(f.x - s / 2), Math.round(f.y - s / 2), Math.round(s), Math.round(s));
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      // falling snow over the view (screen space)
      ctx.save();
      ctx.beginPath(); ctx.rect(vx, vy, vw, vh); ctx.clip();
      for (const s of this.snow) {
        const x = vx + (s.x % vw), y = vy + ((s.y - cam * 0.15) % (vh + 20) + vh + 20) % (vh + 20) - 10;
        ctx.fillStyle = s.c ? '#c8d8ff' : '#7f90c0';
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      ctx.restore();
    },

    pixLine(ctx, ax, ay, bx, by, col, w, bulge, s) {
      // rubber band along the sling face; bulges towards the playfield when kicking
      const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay)));
      ctx.fillStyle = col;
      const L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L, ny = (bx - ax) / L;
      const sgn = (nx * (120 - (ax + bx) / 2) + ny * (400 - (ay + by) / 2)) > 0 ? 1 : -1;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const b = Math.sin(u * Math.PI) * (bulge || 0) * sgn;
        ctx.fillRect(Math.round(ax + (bx - ax) * u + nx * (b + 1.5 * sgn)) - (w > 1 ? 1 : 0), Math.round(ay + (by - ay) * u + ny * (b + 1.5 * sgn)), w, w);
      }
    },

    drawAurora(ctx, t) {
      const a = this.aurora;
      if (a < 0.02) return;
      ctx.save();
      ctx.clip(this.skyPath);
      const tex = this.auroraTex;
      for (let layer = 0; layer < 2; layer++) {
        ctx.globalAlpha = Math.min(1, a * (layer ? 0.55 : 0.9));
        for (let x = 8; x < 248; x += 2) {
          const yc = 52 + layer * 14 + 16 * Math.sin(x * 0.028 + t * 0.35 + layer * 2) + 7 * Math.sin(x * 0.071 - t * 0.6 + layer);
          const hh = 34 + 14 * Math.sin(x * 0.05 + t * 0.9 + layer * 3);
          const tx = (x * 1.3 + t * (6 + layer * 4) + layer * 20) % 62;
          ctx.drawImage(tex, Math.floor(tx), 0, 2, 56, x, Math.round(yc - hh * 0.75), 2, Math.round(hh));
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    },

    drawSleigh(ctx) {
      const s = this.sleigh;
      const u = s.t / 4;
      const x = Math.round(260 - u * 300), y = Math.round(44 + Math.sin(u * 6) * 6 - u * 10);
      const f = Math.floor(s.t * 8) % 2;
      ctx.fillStyle = '#2a1408';
      // reindeer x2
      for (let i = 0; i < 2; i++) {
        const rx = x + i * 9;
        ctx.fillRect(rx, y + 1, 6, 2); ctx.fillRect(rx, y - 1, 1, 2); ctx.fillRect(rx - 1, y - 2, 1, 1); ctx.fillRect(rx + 1, y - 2, 1, 1);
        ctx.fillRect(rx + (f ? 1 : 0), y + 3, 1, 2); ctx.fillRect(rx + 4 + (f ? 0 : 1), y + 3, 1, 2);
        if (i === 0) { ctx.fillStyle = '#ff3040'; ctx.fillRect(rx - 1, y, 1, 1); ctx.fillStyle = '#2a1408'; }
      }
      // reins + sleigh + santa
      ctx.fillStyle = '#c8a050'; ctx.fillRect(x + 6, y + 1, 15, 1);
      ctx.fillStyle = '#b01a2c'; ctx.fillRect(x + 21, y + 1, 8, 3); ctx.fillRect(x + 27, y - 1, 2, 2);
      ctx.fillStyle = '#e0a83a'; ctx.fillRect(x + 20, y + 4, 10, 1);
      ctx.fillStyle = '#d8243a'; ctx.fillRect(x + 23, y - 2, 3, 3);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 23, y - 3, 3, 1);
      // sparkle trail
      for (let i = 1; i < 8; i++) { ctx.fillStyle = i % 2 ? '#fff4c0' : '#9fe0ff'; ctx.fillRect(x + 30 + i * 4, y + 2 + Math.round(Math.sin(i + s.t * 9) * 2), 1, 1); }
    },

    drawSpinner(ctx, w) {
      const S = G.TABLE.spinner;
      const c = Math.abs(Math.cos(w.spin.angle));
      const h = Math.max(1, Math.round(c * 5));
      ctx.fillStyle = '#06070f'; ctx.fillRect(S.x - S.w / 2 - 1, S.y - 1, S.w + 2, 2);
      ctx.fillStyle = '#9098b0'; ctx.fillRect(S.x - S.w / 2, S.y - (h >> 1), S.w, h);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(S.x - S.w / 2, S.y - (h >> 1), S.w, 1);
      ctx.fillStyle = '#d8243a'; ctx.fillRect(S.x - 2, S.y - (h >> 1), 4, h);
    },

    drawGate(ctx, g) {
      const sw = g.swing;
      ctx.fillStyle = '#e8ecf8';
      const n = Math.ceil(Math.hypot(g.dx, g.dy));
      for (let i = 0; i <= n; i += 1) {
        const u = i / n;
        ctx.fillRect(Math.round(g.ax + g.dx * u + g.gnx * sw * 3), Math.round(g.ay + g.dy * u + g.gny * sw * 3), 1, 1);
      }
    },

    drawPlunger(ctx, w, game) {
      const P = G.TABLE.plunger;
      const y = Math.round(w.plungerY);
      ctx.fillStyle = '#06070f'; ctx.fillRect(P.x0 - 1, y - 2, P.x1 - P.x0 + 2, 4);
      ctx.fillStyle = '#d8243a'; ctx.fillRect(P.x0, y - 1, P.x1 - P.x0, 2);
      ctx.fillStyle = '#c6cee6'; ctx.fillRect(P.x - 1, y + 1, 3, 640 - y);
      // spring
      ctx.fillStyle = '#8890a8';
      const len = 630 - y;
      for (let i = 0; i < 8; i++) ctx.fillRect(P.x - 4, Math.round(y + 3 + (i * len) / 8), 9, 1);
      // power meter while pulling
      if (w.plungerPull > 0.01) {
        const h = Math.round(w.plungerPull * 40);
        ctx.fillStyle = '#06070f'; ctx.fillRect(226, 560, 4, 42);
        ctx.fillStyle = w.plungerPull > 0.9 ? '#ff4060' : '#ffd36a'; ctx.fillRect(227, 601 - h, 2, h);
      }
    },

    drawFlipper(ctx, f) {
      const F = G.art.flip, T = G.TABLE;
      const i = G.clamp(Math.round(((f.a - T.flipUp) / (T.flipRest - T.flipUp)) * F.steps), 0, F.steps);
      const fr = F[f.side > 0 ? 'L' : 'R'][i];
      ctx.drawImage(fr, Math.round(f.x - F.size / 2), Math.round(f.y - F.size / 2));
    },

    drawBall(ctx, b) {
      const A = G.art;
      if (b.mode === 'rail' && b.z > 0.5) {
        const z = b.z;
        ctx.globalAlpha = 0.6;
        ctx.drawImage(A.shadow, Math.round(b.x - 5.5 + z * 0.15), Math.round(b.y - 3.5 + z * 0.1));
        ctx.globalAlpha = 1;
        const s = 1 + z / 70;
        const size = Math.round(11 * s);
        ctx.drawImage(A.ball, Math.round(b.x - size / 2), Math.round(b.y - z * 0.55 - size / 2), size, size);
        return;
      }
      ctx.drawImage(A.shadow, Math.round(b.x - 4.5), Math.round(b.y - 1.5));
      ctx.drawImage(A.ball, Math.round(b.x - 5.5), Math.round(b.y - 5.5));
    },

    drawLamps(ctx, game, t) {
      const L = G.art.lamps;
      const w = game.w;
      const blinkF = Math.floor(t * 6) % 2 === 0, blinkS = Math.floor(t * 2.5) % 2 === 0, chase = Math.floor(t * 10);
      const on = (id) => { const s = L[id]; if (s) ctx.drawImage(s.cv, s.x, s.y); };
      // top lanes (skill shot lane blinks before launch)
      ['laneJ', 'laneU', 'laneL'].forEach((id, i) => {
        if (game.lanes[i]) on(id);
        else if (game.state === 'serve' && game.skillLane === i && blinkF) on(id);
      });
      // NORDLYS letters
      for (let i = 0; i < 7; i++) {
        if (game.multiball) { if ((chase + i) % 7 < 3) on('n' + i); }
        else if (i < game.letters) on('n' + i);
        else if (i === game.letters && blinkS) on('n' + i);
      }
      if (game.multiball ? blinkF : game.letters >= 7 ? true : false) on('star');
      // shot arrows: the current goals flash fast, the rest glow now and then
      const goal = game.goals().shots;
      const want = (k) => goal.indexOf(k) >= 0;
      if (game.multiball && game.jackpotLit && blinkF) on('jackpot');
      if (want('ramp') ? blinkF : Math.floor(t * 1.5) % 4 === 0) on('rampArrow');
      if (want('orbit') ? blinkF : Math.floor(t * 1.5 + 1) % 4 === 0) on('orbitArrow');
      if (game.extraBallLit) on('extraBall');
      if (want('saucer') ? blinkF : Math.floor(t * 1.5 + 2) % 4 === 0) on('saucerArrow');
      if (want('drops') && blinkF) w.drops.forEach((d, i) => { if (d.active) on('drop' + (i + 1)); });
      if (want('lanes') && !blinkF) ['laneJ', 'laneU', 'laneL'].forEach((id, i) => { if (!game.lanes[i]) on(id); });
      w.drops.forEach((d, i) => { if (!d.active) on('drop' + (i + 1)); });
      ['lysL', 'lysY', 'lysS'].forEach((id, i) => { if (game.lys[i]) on(id); });
      if (w.kickbackLit) { on('kickback'); on('kTarget'); } else if (blinkS) on('kTarget');
      for (let k = 2; k <= 6; k++) if (game.bonusX >= k) on('x' + k);
      if (game.extraBalls > 0) on('shootAgain');
      else if (game.ballSave > 0 && (game.ballSave > 2 ? blinkS : blinkF)) on('shootAgain');
      if (w.balls.some((b) => b.inside && b.inside.has('inL'))) on('inL');
      if (w.balls.some((b) => b.inside && b.inside.has('inR'))) on('inR');
      if (game.tilted) return;
    },

    // ---------- backglass art for the landscape side panel ----------
    makeBackglass(w, h) {
      const p = new G.Pix(w, h), C = G.C;
      const sky0 = C('#03040f'), sky1 = C('#0b1236'), sky2 = C('#1a2658');
      const horizon = Math.round(h * 0.62);
      p.fill(0, 0, w, h, (x, y) => {
        const k = y / horizon;
        const b = G.BAYER[(y & 3) * 4 + (x & 3)];
        if (y < horizon && G.hash2(x + 7, y) > 0.992) return C('#d8e0ff');
        return k < 0.5 ? (k / 0.5 > b ? sky1 : sky0) : ((k - 0.5) / 0.5 > b ? sky2 : sky1);
      });
      // aurora curtains
      for (let x = 0; x < w; x++) {
        const yc = h * 0.33 + 12 * Math.sin(x * 0.05) + 7 * Math.sin(x * 0.13 + 1);
        const hh = 30 + 12 * Math.sin(x * 0.07 + 2);
        for (let y = Math.round(yc - hh); y < yc; y++) {
          const k = (y - (yc - hh)) / hh;
          const b = G.BAYER[(y & 3) * 4 + (x & 3)];
          if (k * (0.6 + 0.4 * Math.sin(x * 0.8)) > b * 0.9) p.set(x, y, k > 0.7 ? C('#3cff9a') : k > 0.4 ? C('#18b870') : C('#7a3ad0'));
        }
      }
      // moon with a sleigh crossing it
      const mx = Math.round(w * 0.78), my = Math.round(h * 0.47), mr = Math.max(8, Math.round(w * 0.07));
      p.disc(mx, my, mr, C('#ece4b8')); p.disc(mx + 2, my - 2, mr * 0.3, C('#d0c898'));
      const sx = mx - mr - 6, sy = my - 1, dk = C('#05060c');
      for (let i = 0; i < 2; i++) { const rx = sx + i * 8; p.rect(rx, sy, 5, 2, dk); p.set(rx, sy - 1, dk); p.set(rx, sy - 2, dk); p.set(rx + 1, sy + 2, dk); p.set(rx + 4, sy + 2, dk); }
      p.rect(sx + 16, sy, 9, 1, dk); p.rect(sx + 25, sy - 1, 8, 3, dk); p.rect(sx + 31, sy - 3, 2, 2, dk); p.rect(sx + 24, sy + 2, 10, 1, dk); p.rect(sx + 27, sy - 3, 3, 2, dk);
      // mountains
      for (let x = 0; x < w; x++) {
        const r1 = horizon - 26 + 9 * Math.sin(x * 0.045 + 1) + 5 * Math.sin(x * 0.13);
        const r2 = horizon - 12 + 5 * Math.sin(x * 0.03 + 2);
        for (let y = Math.round(r1); y < horizon; y++) p.set(x, y, y < r1 + 2 ? C('#7d92c4') : C('#1a2958'));
        for (let y = Math.round(r2); y < horizon; y++) p.set(x, y, C('#0f1a40'));
      }
      // river with wharf houses on stilts and their reflections
      for (let y = horizon; y < h; y++) for (let x = 0; x < w; x++) p.set(x, y, (y + (x >> 3)) % 5 === 0 ? C('#16224e') : C('#0b1236'));
      const cols = ['#b02a2a', '#d8962a', '#e0dccc', '#3f6fae', '#c8b040', '#a83030', '#e8e0c8'];
      let x = 2, i = 0;
      while (x < w - 6) {
        const hw = 10 + ((i * 7) % 5), hh = 16 + ((i * 5) % 9), col = cols[i % cols.length];
        const top = horizon - hh + 4;
        p.rect(x, top, hw, hh - 2, C(col));
        for (let k = x + 1; k < x + hw; k += 3) for (let y = top + 4; y < horizon + 2; y++) if ((y + k) % 6) p.set(k, y, C(G.shadeHex(col, -0.3)));
        p.poly([[x - 1, top + 1], [x + hw / 2, top - 5], [x + hw + 1, top + 1]], C('#3a2020'));
        p.poly([[x - 1, top + 1], [x + hw / 2, top - 5], [x + hw + 1, top + 1], [x + hw - 1, top + 1], [x + hw / 2, top - 3], [x + 1, top + 1]], C('#e8f0ff'));
        for (let wy = top + 4; wy < horizon - 2; wy += 5) for (let wx = x + 2; wx < x + hw - 2; wx += 4) {
          const lit = G.hash2(wx, wy) > 0.45;
          p.rect(wx, wy, 2, 2, lit ? C('#ffd36a') : C('#141a36'));
          if (lit) for (let ry = 0; ry < 8; ry += 2) p.set(wx + (ry % 4 ? 1 : 0), horizon + 2 + (horizon - wy) * 0.6 + ry, C('#a07a30'));
        }
        for (let k = x + 1; k < x + hw; k += 4) p.rect(k, horizon - 2, 1, 4, C('#2a1408'));
        x += hw + 1; i++;
      }
      p.text('GOD JUL', Math.round(w / 2 - 20), h - 12, C('#ff6070'));
      return p.toCanvas();
    },
  });
})();
