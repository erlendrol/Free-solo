'use strict';
/* SKIHOPP view: the big hill at night, seen from the side with the slope's surface tilted towards the camera
   (so the distance lines, the K line and the green leader line can be seen). The camera follows the jumper and
   zooms out in flight. Drawn per frame from small quads and cached pictures only. */
(function () {
  const G = window.G;
  const H = G.HILL;
  const TAU = Math.PI * 2;
  const REF = 20;                    // parallax reference (css px per metre) for the backdrop

  // ground under the inrun: the inrun deck stands on a supporting hill, higher towards the top
  function inrunY(x) {
    // x on the inrun (x <= 0) -> y of the track (search the sampled inrun)
    const ix = H.ix, iy = H.iy;
    if (x >= 0) return 0;
    for (let i = 1; i < ix.length; i++) if (ix[i] <= x) { const f = (x - ix[i - 1]) / (ix[i] - ix[i - 1]); return iy[i - 1] + (iy[i] - iy[i - 1]) * f; }
    return iy[iy.length - 1] + (ix[ix.length - 1] - x) * 0.2;
  }
  function groundY(x) {
    if (x >= 0) return H.y(x);
    const top = H.ix[H.ix.length - 1];
    const xi = Math.max(x, top);
    const sup = 0.7 + 5.5 * G.smooth((-xi - 8) / 72);
    let y = inrunY(xi) - sup;
    if (x < top) y -= (top - x) * 0.25;            // the hillside behind the tower
    // blend into the landing hill below the table
    if (x > -6) y = G.lerp(y, H.y(0), G.smooth((x + 6) / 6));
    return y;
  }

  class HoppRun {
    constructor(o) {
      this.o = o;
      this.seat = o.seat;
      this.human = !!o.human && !o.demo;
      this.demo = !!o.demo;
      this.sim = new G.HoppSim({ seed: o.seed || 1, startDelay: o.demo ? 0.2 : 1.2 });
      if (this.demo) { this.sim.s = 30; this.sim.v = 24.6; }
      this.bot = this.human ? null : new G.HoppBot(this.sim, o.level, (o.seed || 1) * 7 + 3, o.skill || 0);
      this.look = G.lookOf(this.seat, 'jump', o.bib || this.seat + 1);
      this.cam = { x: -40, y: 20, ppm: 30, vx: 0, vy: 0 };
      this.parts = new G.Particles(300);
      this.snow = new G.Snowfall(80);
      this.pops = [];
      this.t = 0;
      this.leader = o.leader || null;          // {dist, name, seat} for the green line
      this.finger = { x: 0, y: 0, down: false, since: null };
      this.doneT = 0;
      this.crowdFrame = 0; this.cheerT = 0;
      this.hintEdge = o.firstTime;
      this.snapCam();
    }
    snapCam() { const s = this.sim; const t = this.camTarget(); this.cam.x = t.x; this.cam.y = t.y; this.cam.ppm = t.ppm; void s; }
    camTarget() {
      const s = this.sim, W = G.W, Hh = G.H;
      const base = Math.min(W / 34, Hh / 20) * (G.portrait ? 1.3 : 1) * (this.o.zoom || 1);
      let x = s.x, y = s.y, ppm = base;
      if (s.phase === 'inrun') { x = s.x + 6; y = s.y - 2; ppm = base * 1.15; }
      else if (s.phase === 'air') {
        // keep the slope under the jumper in view: zoom out with height
        const gy = H.y(s.x + 4), hgt = Math.max(0, s.y - gy);
        ppm = G.clamp((Hh * 0.52) / Math.max(1, hgt + 1.5), base * 0.8, base * 1.1);
        x = s.x + 0.16 * W / ppm; y = (s.y + gy) / 2 + 0.4;
      } else { x = s.x + 5; y = s.y + 2.5; ppm = base * 1.05; }
      return { x, y, ppm };
    }
    press() { if (this.sim.phase !== 'done') { this.sim.press(); this.finger.since = 0; } }
    release() { this.sim.release(); }
    get done() { return this.sim.phase === 'done' && this.doneT > 1.6; }
    // player input: any finger or the action keys are the one button
    down() { this.press(); }
    up() { if (G.input.pointers.size === 0 && !G.input.keyHeld(G.PLAY_KEYS.hold.concat(G.PLAY_KEYS.a, G.PLAY_KEYS.b))) this.release(); }
    key(code, down) {
      const K = G.PLAY_KEYS;
      if (!K.hold.includes(code) && !K.a.includes(code) && !K.b.includes(code)) return;
      if (down) this.press(); else if (G.input.pointers.size === 0 && !G.input.keyHeld(K.hold.concat(K.a, K.b))) this.release();
    }
    releaseAll() { this.release(); }
    result() { return this.sim.result; }
    // one word per slot: a new one in the same place replaces the old (which fades out upwards)
    pop(text, col, size, life, y) {
      y = y == null ? 0.3 : y;
      for (const p of this.pops) if (p.y === y && !p.out) { p.out = p.t; p.life = Math.min(p.life, p.t + 0.18); }
      this.pops.push({ text, col: col || '#ffffff', size: size || 30, t: 0, life: life || 1.6, y });
      if (this.pops.length > 6) this.pops.shift();
    }

    update(dt) {
      this.t += dt;
      const s = this.sim;
      if (this.bot) this.bot.update(dt);
      s.update(dt);
      if (s.phase === 'done') this.doneT += dt;
      // finger for the demo: mirrors the bot's button
      this.finger.down = s.hold;
      if (this.finger.since != null) this.finger.since += dt;
      if (this.bot && s.pressCount !== this.lastPc) { this.lastPc = s.pressCount; this.finger.since = 0; }
      for (const e of s.events) this.onEvent(e);
      s.events.length = 0;
      // camera
      const T = this.camTarget(), c = this.cam;
      const k = 1 - Math.exp(-dt * (s.phase === 'air' ? 5 : 4));
      const ox = c.x, oy = c.y;
      c.x += (T.x - c.x) * k; c.y += (T.y - c.y) * k; c.ppm += (T.ppm - c.ppm) * (1 - Math.exp(-dt * 1.5));
      c.vx = dt > 0 ? (c.x - ox) / dt : 0; c.vy = dt > 0 ? (c.y - oy) / dt : 0;
      this.parts.update(dt);
      this.snow.wind = -30 - (s.phase === 'air' ? 20 : 0);
      this.snow.update(dt, c.vx * c.ppm * 0.25, -c.vy * c.ppm * 0.25);
      for (const p of this.pops) p.t += dt;
      this.pops = this.pops.filter((p) => p.t < p.life);
      if (this.cheerT > 0) { this.cheerT -= dt; this.crowdFrame = Math.floor(this.t * 5) % 2; } else this.crowdFrame = 0;
      // the sound of the hill
      if (!this.demo || this.o.demoSound) {
        const v = s.phase === 'inrun' ? s.v : Math.hypot(s.vx, s.vy);
        G.audio.amb({ wind: s.phase === 'air' ? G.clamp(v / 30, 0, 1) : 0, whistle: s.phase === 'air' ? G.clamp((s.a - 0.3) * 1.2, 0, 1) : 0, snow: s.phase === 'inrun' ? G.clamp(v / 26, 0, 1) * 0.8 : s.phase === 'landed' ? G.clamp(s.v / 28, 0, 1) : 0 });
        G.audio.crowd(0.45 + (s.phase === 'air' ? 0.25 : 0));
      }
    }
    onEvent(e) {
      const s = this.sim, A = G.audio, snd = !this.demo || this.o.demoSound;
      switch (e.type) {
        case 'jump':
          if (snd) A.sfx('takeoff', 0.5, 0.4 + e.q * 0.6);
          this.parts.burst(s.x, s.y, 14, { sp: 4, vy: -2, life: 0.7, s: 0.5, kind: 'snow', g: -2, ang: Math.PI * 0.75, spread: 1.4 });
          if (!this.demo) {
            if (e.perfect) this.pop('PERFEKT SATS!', '#9effa8', 30, 1.4, 0.24);
            else if (e.q > 0.7) this.pop('GOD SATS', '#e8f0ff', 24, 1.2, 0.24);
            else if (e.err < 0) this.pop('FOR TIDLIG', '#ffb070', 24, 1.2, 0.24);
            else this.pop('FOR SEINT', '#ffb070', 24, 1.2, 0.24);
          }
          break;
        case 'edge': break;
        case 'gust': if (snd && e.k > 0.8) A.sfx('gust', 0.3, e.k * 0.6); break;
        case 'land': {
          const big = e.dist >= H.K;
          if (snd) A.sfx(e.fall ? 'crash' : 'land', 0.5, 0.5 + G.clamp(e.perp / 10, 0, 0.5));
          this.parts.burst(s.x, s.y, e.fall ? 40 : 26, { sp: 6, vx: s.vx * 0.3, vy: 1, life: 1, s: 0.7, kind: 'snow', g: -6, ang: Math.PI * 0.4, spread: 2 });
          if (snd) A.cheer(e.fall ? 0.3 : G.clamp(0.35 + (e.dist - 90) / 40, 0.3, 1), big && !e.fall);
          this.cheerT = e.fall ? 1 : big ? 3.5 : 1.8;
          if (!this.demo) {
            this.distPop = { t: 0, dist: e.dist, fall: e.fall, kind: e.kind };
            const word = e.fall ? 'FALL!' : e.kind === 'telemark' ? 'TELEMARK!' : e.kind === 'early' ? 'TIDLIG TELEMARK' : 'TO BEIN';
            this.pop(word, e.fall ? '#ff8a7a' : e.kind === 'telemark' ? '#9effa8' : '#ffe08a', 26, 2.2, 0.66);
            if (this.human) G.vibrate(e.fall ? [60, 40, 60] : 30);
          }
          break;
        }
        default: break;
      }
    }

    // ---------- drawing ----------
    tf(x, y) { const c = this.cam; return [G.W / 2 + (x - c.x) * c.ppm, G.H / 2 - (y - c.y) * c.ppm]; }
    render(ctx) {
      const W = G.W, Hh = G.H, c = this.cam, s = this.sim, ppm = c.ppm, t = this.t;
      // backdrop: horizon a little above the middle; the valley layers rise as the camera comes down
      const hz = Hh * 0.47;
      G.backdrop(ctx, { horizon: hz, camX: c.x * REF, camY: -(c.y + 70) * REF * 0.55, town: true, seed: 0, aurora: 1, forestF: 0.32 });
      const X = (x) => W / 2 + (x - c.x) * ppm, Y = (y) => Hh / 2 - (y - c.y) * ppm;
      const xl = c.x - W / 2 / ppm - 4, xr = c.x + W / 2 / ppm + 4;
      const band = 1.4 * ppm;          // the slope's surface seen at a grazing angle
      // floodlight masts behind the hill (far side)
      for (const mx of [-60, -25, 15, 55, 95, 135, 175]) {
        if (mx < xl - 10 || mx > xr + 10) continue;
        const gy = groundY(mx), top = gy + 26;
        const sx = X(mx), sy0 = Y(gy) - band, sy1 = Y(top);
        ctx.fillStyle = '#2a3048'; ctx.fillRect(sx - 0.18 * ppm, sy1, 0.36 * ppm, sy0 - sy1);
        ctx.fillStyle = '#3a4260'; ctx.fillRect(sx - 1.6 * ppm, sy1 - 0.6 * ppm, 3.2 * ppm, 0.9 * ppm);
        ctx.globalCompositeOperation = 'lighter';
        const gl = 7 * ppm;
        ctx.globalAlpha = 0.75; ctx.drawImage(G.art.spr.warm, sx - gl / 2, sy1 - gl / 2, gl, gl);
        ctx.globalAlpha = 1;
        for (let i = -1; i <= 1; i++) ctx.drawImage(G.art.spr.gold, sx + i * ppm - 0.7 * ppm, sy1 - 0.9 * ppm, 1.4 * ppm, 1.4 * ppm);
        ctx.globalCompositeOperation = 'source-over';
      }
      // judges' tower beside the K point (behind the slope)
      {
        const jx = 74, gy = H.y(jx) + 0.6, tw = 5.5 * ppm, th = 8.4 * ppm;
        const img = G.art.prop('judges|' + G.pq(ppm), 5.5 * G.pq(ppm), 9.6 * G.pq(ppm), (x, w, h) => {
          const th2 = h * 0.85;
          x.fillStyle = '#5a3424'; x.fillRect(w * 0.1, h - th2, w * 0.8, th2);
          x.fillStyle = 'rgba(0,0,0,0.15)'; for (let i = 0; i < 9; i++) x.fillRect(w * 0.1 + i * w * 0.09, h - th2, 1, th2);
          x.fillStyle = '#2a2a3a'; x.fillRect(0, h - th2 - h * 0.06, w, h * 0.08);
          x.fillStyle = '#eef4ff'; x.fillRect(-1, h - th2 - h * 0.09, w + 2, h * 0.04);
          for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) {
            const wx = w * (0.18 + i * 0.24), wy = h - th2 + h * (0.06 + r * 0.19);
            x.fillStyle = r === 0 ? '#ffe7a0' : (r + i) % 2 ? '#ffd27a' : '#2a3456'; x.fillRect(wx, wy, w * 0.16, h * 0.1);
          }
          x.fillStyle = '#ffffff'; x.font = `900 ${h * 0.05}px Arial`; x.textAlign = 'center'; x.fillText('DOMMERTÅRN', w / 2, h - th2 + h * 0.02);
        });
        ctx.drawImage(img, X(jx) - tw / 2, Y(gy) - band - th, tw, 9.6 * ppm);
      }
      this.drawCrowd(ctx, X, Y, band, ppm, xl, xr);
      // the hill: surface band (top), near wall below. Quads per 1.5 m
      const step = Math.max(1, 26 / ppm);
      const g = ctx.createLinearGradient(0, Hh * 0.3, 0, Hh);
      g.addColorStop(0, '#9aaad6'); g.addColorStop(1, '#55669c');
      let px = null, py = null;
      for (let x = Math.floor(xl / step) * step; x <= xr + step; x += step) {
        const sx = X(x), sy = Y(groundY(x));
        if (px != null) {
          // near wall
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(sx + 0.7, sy); ctx.lineTo(sx + 0.7, Hh + 2); ctx.lineTo(px, Hh + 2); ctx.closePath(); ctx.fill();
          // surface band
          ctx.fillStyle = x > 1 ? '#eef3fc' : '#dde6f6';
          ctx.beginPath(); ctx.moveTo(px, py - band); ctx.lineTo(sx + 0.7, sy - band); ctx.lineTo(sx + 0.7, sy + 0.6); ctx.lineTo(px, py + 0.6); ctx.closePath(); ctx.fill();
        }
        px = sx; py = sy;
      }
      // spruce twigs along the edges of the landing slope (as on real hills) and the distance lines
      for (let d = 10; d <= 150; d += 1) {
        const x = H.xAtDist(d);
        if (x < xl || x > xr) continue;
        const sx = X(x), sy = Y(H.y(x));
        if (d % 2 === 0) { ctx.fillStyle = 'rgba(24,64,50,0.8)'; ctx.fillRect(sx - 0.2 * ppm, sy - 0.08 * ppm, 0.4 * ppm, 0.2 * ppm); ctx.fillRect(sx - 0.2 * ppm, sy - band - 0.04 * ppm, 0.4 * ppm, 0.16 * ppm); }
        if (d % 5 === 0 && d >= 60 && d <= 140) {
          const col = d === H.K ? '#e8303a' : d === H.HS ? '#e8303a' : '#3a78e0';
          const w = d === H.K ? 0.35 : 0.16;
          ctx.fillStyle = col; ctx.fillRect(sx - w * ppm / 2, sy - band, w * ppm, band);
          if (d % 10 === 0) {
            const b = G.art.prop('dm|' + d + '|' + G.pq(ppm), 2.2 * G.pq(ppm), 1.1 * G.pq(ppm), (x2, w2, h2) => {
              x2.fillStyle = d === H.K || d === H.HS ? '#d82838' : '#1f4fb0'; x2.fillRect(0, 0, w2, h2);
              x2.fillStyle = '#fff'; x2.font = `900 ${h2 * 0.75}px Arial`; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(String(d), w2 / 2, h2 / 2 + 1);
            });
            ctx.drawImage(b, sx - 1.1 * ppm, sy - band - 1.4 * ppm, 2.2 * ppm, 1.1 * ppm);
          }
        }
      }
      // the leader's line (green laser) on the slope
      if (this.leader && this.leader.dist > 20) {
        const lx = H.xAtDist(this.leader.dist);
        if (lx > xl && lx < xr) {
          const sx = X(lx), sy = Y(H.y(lx));
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(80,255,140,0.9)'; ctx.fillRect(sx - 0.12 * ppm, sy - band, 0.24 * ppm, band);
          ctx.globalAlpha = 0.6; ctx.drawImage(G.art.spr.green, sx - 1.2 * ppm, sy - band - 0.6 * ppm, 2.4 * ppm, band + 1.2 * ppm); ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
      }
      // torches along the far edge of the landing hill and the outrun
      for (let x = 20; x <= 230; x += 14) {
        if (x < xl - 3 || x > xr + 3) continue;
        G.art.torch(ctx, X(x), Y(H.y(x)) - band + 1, 2.2 * ppm, t, x);
      }
      this.drawInrun(ctx, X, Y, ppm, xl, xr, band);
      // the jumper
      this.drawJumper(ctx, X, Y, ppm, band);
      this.parts.draw(ctx, (x, y) => [X(x), Y(y) - band * 0.5], ppm);
      this.drawForeground(ctx, X, Y, ppm, xl, xr);
      this.snow.draw(ctx, 0.8);
      if (!this.hideHud) this.drawHud(ctx);
    }
    // spruces on the near side of the hill, low in the picture (depth)
    drawForeground(ctx, X, Y, ppm, xl, xr) {
      const slot = 17;
      for (let i = Math.floor((xl - 10) / slot); i <= Math.ceil((xr + 10) / slot); i++) {
        if (G.hash(i, 71) < 0.35) continue;
        const x = i * slot + G.hash(i, 72) * 8, hgt = 7 + G.hash(i, 73) * 6;
        const gy = groundY(x) - 7 - G.hash(i, 74) * 5;
        const img = G.art.prop('fgtree|' + (i % 5), 6 * 30, 13 * 30, (x2, w, h) => G.art.spruce(x2, w / 2, h, h * 0.95, 900 + (i % 5), { col: '#0e2236', dark: '#08182a', snow: '#c8d6f0', trunk: '#0a0f1a' }));
        const sc = hgt / 13;
        ctx.drawImage(img, X(x) - 3 * ppm * sc, Y(gy) - 13 * ppm * sc, 6 * ppm * sc, 13 * ppm * sc);
      }
    }
    drawCrowd(ctx, X, Y, band, ppm, xl, xr) {
      // stands with spectators in the outrun (behind the slope) and a banner fence
      const x0 = 150, x1 = 245;
      if (xr < x0 - 5 || xl > x1 + 5) return;
      const ref = 30, bw = 32, bh = 7;
      for (let bx = x0; bx < x1; bx += bw) {
        if (bx + bw < xl || bx > xr) continue;
        const img = G.art.prop('hcrowd|' + bx + '|' + this.crowdFrame, bw * ref, bh * ref, (x, w, h) => G.art.paintCrowd(x, 0, w, h, { seed: 300 + bx, rows: 5 }, this.crowdFrame));
        const gy = H.y(bx + bw / 2);
        ctx.drawImage(img, X(bx), Y(gy) - band - bh * ppm * 0.98, bw * ppm, bh * ppm);
      }
      // banner fence in front of the crowd
      for (let bx = x0, i = 0; bx < x1; bx += 9, i++) {
        if (bx + 9 < xl || bx > xr) continue;
        const ad = G.art.ADS[i % G.art.ADS.length];
        const img = G.art.board(ad[0], 8.6 * 24, 1.1 * 24, ad[1], ad[2]);
        const gy = H.y(bx + 4.5);
        ctx.drawImage(img, X(bx), Y(gy) - band - 1.1 * ppm, 8.6 * ppm, 1.1 * ppm);
      }
      // flags on poles
      for (let bx = x0 + 4, i = 0; bx < x1; bx += 12, i++) {
        if (bx < xl || bx > xr) continue;
        const gy = H.y(bx);
        G.art.flag(ctx, i % 3 === 1 ? G.SEATS[i % 4].col : 'no', X(bx), Y(gy) - band - 5 * ppm, 5 * ppm, 2.2 * ppm, this.t, i);
      }
    }
    drawInrun(ctx, X, Y, ppm, xl, xr, band) {
      const ix = H.ix, iy = H.iy;
      const deck = 0.9 * ppm;
      // supports
      for (let i = 10; i < ix.length; i += 12) {
        const x = ix[i];
        if (x < xl - 2 || x > xr + 2) continue;
        const sx = X(x), sy = Y(iy[i]) + deck, gy = Y(groundY(x)) - band * 0.5;
        if (gy > sy) { ctx.fillStyle = '#3a2a22'; ctx.fillRect(sx - 0.2 * ppm, sy, 0.4 * ppm, gy - sy); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(sx + 0.05 * ppm, sy, 0.15 * ppm, gy - sy); }
      }
      // the deck and the icy track as quads
      let p = null;
      for (let i = 0; i < ix.length; i += 2) {
        const x = ix[i];
        if (x < xl - 3 || x > xr + 3) { p = null; continue; }
        const sx = X(x), sy = Y(iy[i]);
        if (p) {
          ctx.fillStyle = '#4a3226';
          ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(sx, sy); ctx.lineTo(sx, sy + deck); ctx.lineTo(p[0], p[1] + deck); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#cfe4ff';
          ctx.beginPath(); ctx.moveTo(p[0], p[1] - 0.25 * ppm); ctx.lineTo(sx, sy - 0.25 * ppm); ctx.lineTo(sx, sy + 0.12 * ppm); ctx.lineTo(p[0], p[1] + 0.12 * ppm); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#7a5a40';
          ctx.beginPath(); ctx.moveTo(p[0], p[1] - 0.9 * ppm); ctx.lineTo(sx, sy - 0.9 * ppm); ctx.lineTo(sx, sy - 0.78 * ppm); ctx.lineTo(p[0], p[1] - 0.78 * ppm); ctx.closePath(); ctx.fill();
        }
        p = [sx, sy];
      }
      // lamps along the inrun
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 6; i < ix.length; i += 16) {
        const x = ix[i];
        if (x < xl || x > xr) continue;
        const sx = X(x), sy = Y(iy[i]) - 1.3 * ppm;
        ctx.drawImage(G.art.spr.warm, sx - 1.4 * ppm, sy - 1.4 * ppm, 2.8 * ppm, 2.8 * ppm);
      }
      ctx.globalCompositeOperation = 'source-over';
      // the edge: a small light board (green when the jumper is on the inrun)
      if (xl < 2 && xr > -4) {
        const sx = X(0), sy = Y(0);
        ctx.fillStyle = '#1a1a24'; ctx.fillRect(sx - 0.1 * ppm, sy - 0.25 * ppm, 0.25 * ppm, deck + 0.25 * ppm);
        if (this.hintEdge && this.sim.phase === 'inrun' && this.human) {
          const a = 0.5 + 0.5 * Math.sin(this.t * 8);
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
          ctx.drawImage(G.art.spr.gold, sx - 2 * ppm, sy - 2.5 * ppm, 4 * ppm, 4 * ppm);
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        }
      }
      // the start tower at the top
      const tx = ix[ix.length - 1], ty = iy[iy.length - 1];
      if (tx > xl - 12 && tx < xr + 4) {
        const img = G.art.prop('tower|' + G.pq(ppm), 10 * G.pq(ppm), 12 * G.pq(ppm), (x, w, h) => {
          x.fillStyle = '#4a3226'; x.fillRect(w * 0.15, h * 0.35, w * 0.7, h * 0.65);
          x.fillStyle = 'rgba(0,0,0,0.2)'; for (let i = 0; i < 7; i++) x.fillRect(w * 0.15 + i * w * 0.1, h * 0.35, 1.2, h * 0.65);
          x.fillStyle = '#2a2030'; x.beginPath(); x.moveTo(w * 0.05, h * 0.37); x.lineTo(w * 0.5, h * 0.12); x.lineTo(w * 0.95, h * 0.37); x.fill();
          x.fillStyle = '#eef4ff'; x.beginPath(); x.moveTo(w * 0.03, h * 0.38); x.lineTo(w * 0.5, h * 0.1); x.lineTo(w * 0.97, h * 0.38); x.lineTo(w * 0.9, h * 0.38); x.lineTo(w * 0.5, h * 0.16); x.lineTo(w * 0.1, h * 0.38); x.fill();
          x.fillStyle = '#ffd27a'; x.fillRect(w * 0.25, h * 0.48, w * 0.18, h * 0.14); x.fillRect(w * 0.57, h * 0.48, w * 0.18, h * 0.14);
          x.fillStyle = '#ffffff'; x.font = `900 ${h * 0.07}px Arial`; x.textAlign = 'center'; x.fillText('FROSTHEIM', w / 2, h * 0.75);
        });
        ctx.drawImage(img, X(tx) - 6 * ppm, Y(ty) - 9.5 * ppm, 10 * ppm, 12 * ppm);
        G.art.flag(ctx, 'no', X(tx) - 1, Y(ty) - 12.5 * ppm, 4 * ppm, 2.4 * ppm, this.t, 3);
      }
    }
    drawJumper(ctx, X, Y, ppm, band) {
      const s = this.sim;
      let P, rot = s.ang, foot = 0;
      if (s.phase === 'inrun') { P = G.poses.inrun(); }
      else if (s.phase === 'air') {
        const f = G.clamp(s.flightT / 0.25, 0, 1);
        if (s.tJump == null || f < 1) P = G.poses.takeoff(s.tJump == null ? 0.2 : f);
        else if (s.prep && s.t - s.lastPress < 0.6) P = G.poses.telemark(0);
        else P = G.poses.flight(s.a, G.clamp(s.flightT / 0.5, 0, 1));
      } else if (s.phase === 'fall' || (s.landing && s.landing.fall)) { P = G.poses.fallen(G.clamp(s.landT / 0.8, 0, 1)); rot = s.ang + Math.min(1, s.landT) * 0.8; }
      else if (s.landing && s.landing.kind === 'telemark') P = G.poses.telemark(G.clamp((s.landT || 0) / 1.2, 0, 1));
      else P = G.poses.twofoot(G.clamp((s.landT || 0) / 1.2, 0, 1));
      const K = 1.3;                    // athletes are drawn a little larger than the world (easier to read)
      foot = G.figFootY(P, 0.1) * K;
      const e = G.fig.side(P, this.look, ppm * K);
      // the figure stands on the track/slope: offset the hip by the leg length along the surface normal
      const nx = Math.sin(rot) * foot, ny = -Math.cos(rot) * foot;
      const sx = X(s.x) + nx * ppm * (s.phase === 'air' && s.tJump != null ? 0.4 : 1), sy = Y(s.y) + ny * ppm * (s.phase === 'air' && s.tJump != null ? 0.4 : 1) - (s.phase === 'inrun' ? 0 : band * 0.45);
      // shadow on the slope while flying
      if (s.phase === 'air') {
        const gy = H.y(s.x), h = s.y - gy, sh = 3.2 * ppm * G.clamp(1 - h / 25, 0.3, 1);
        ctx.globalAlpha = G.clamp(1 - h / 30, 0.15, 0.7);
        ctx.drawImage(G.art.spr.shadow, X(s.x) - sh, Y(gy) - band * 0.5 - sh * 0.25, sh * 2, sh * 0.5);
        ctx.globalAlpha = 1;
      }
      // speed lines behind the jumper in flight (thin quads, no strokes)
      if (s.phase === 'air' && s.tJump != null) {
        const v = Math.hypot(s.vx, s.vy), ux = -s.vx / v, uy = s.vy / v;
        ctx.fillStyle = 'rgba(230,240,255,0.22)';
        for (let i = 0; i < 4; i++) {
          const off = (i - 1.5) * 0.35 * ppm, len = (1.6 + ((this.t * 7 + i * 0.37) % 1) * 1.6) * ppm;
          const bx = sx - uy * off + ux * ppm * 0.9, by = sy + ux * off * 0 + uy * ppm * 0.9 + off;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + ux * len, by + uy * len); ctx.lineTo(bx + ux * len, by + uy * len + 1.5); ctx.lineTo(bx, by + 1.5); ctx.closePath(); ctx.fill();
        }
      }
      G.fig.draw(ctx, e, sx, sy, rot);
      this.jumperScreen = [sx, sy];
    }
    drawHud(ctx) {
      const u = G.u, W = G.W, Hh = G.H, s = this.sim, UI = G.ui, sf = G.safe;
      if (this.o.attract) return;
      // body-angle gauge while flying
      if (s.phase === 'air' && s.tJump != null && s.flightT > 0.2 && !s.prep) {
        const gx = G.portrait ? W / 2 : W * 0.5, gy = Hh - sf.b - 70 * u, R = 54 * u;
        const img = G.art.prop('gauge|' + Math.round(R), R * 2 + 8, R + 12, (x, w, h) => {
          const cx = w / 2, cy = h - 4;
          const a0 = Math.PI, span = Math.PI;
          const ang = (v) => a0 + (v / 1.08) * span;
          x.lineWidth = R * 0.22; x.lineCap = 'butt';
          x.strokeStyle = 'rgba(6,10,34,0.65)'; x.beginPath(); x.arc(cx, cy, R * 0.82, a0, a0 + span); x.stroke();
          x.lineWidth = R * 0.14;
          x.strokeStyle = '#e8a040'; x.beginPath(); x.arc(cx, cy, R * 0.82, ang(H.A_OPT - H.A_BAND * 2.2), ang(H.A_OPT + H.A_BAND * 1.6)); x.stroke();
          x.strokeStyle = '#46e07a'; x.beginPath(); x.arc(cx, cy, R * 0.82, ang(H.A_OPT - H.A_BAND), ang(H.A_OPT + H.A_BAND)); x.stroke();
          x.strokeStyle = '#e8403a'; x.beginPath(); x.arc(cx, cy, R * 0.82, ang(0.92), a0 + span); x.stroke();
        });
        ctx.drawImage(img, gx - R - 4, gy - R - 8, R * 2 + 8, R + 12);
        const a = Math.PI + (G.clamp(s.a, 0, 1.08) / 1.08) * Math.PI;
        ctx.save(); ctx.translate(gx, gy); ctx.rotate(a);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, -2 * u, R * 0.95, 4 * u);
        ctx.restore();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(gx - 5 * u, gy - 5 * u, 10 * u, 10 * u);
        if (this.human) {
          const e = (s.a - H.A_OPT) / H.A_BAND;
          const txt = e < -1 ? 'HOLD – LEN DEG FRAM' : e > 1 ? 'SLIPP' : '';
          if (txt) UI.text(ctx, txt, gx, gy + 18 * u, { size: 16 * u, weight: 900, align: 'center', color: e > 1 ? '#ffb070' : '#bfe8ff' });
        }
      }
      // telemark cue: in the last moments
      if (this.human && s.phase === 'air' && s.prep && s.t - s.lastPress > 0.6) {
        const a = 0.6 + 0.4 * Math.sin(this.t * 14);
        G.banner(ctx, 'TRYKK – TELEMARK!', Hh * 0.78, { size: 26, color: '#ffe08a', alpha: a });
      }
      if (this.human && s.phase === 'inrun' && s.t > 0.8 && this.hintEdge) {
        G.banner(ctx, s.timeToEdge() < 0.8 ? 'TRYKK PÅ KANTEN!' : 'VENT …', Hh * 0.8, { size: 22, color: s.timeToEdge() < 0.8 ? '#ffe08a' : '#c8d4ff' });
      }
      // wind and speed (top centre)
      if (!this.demo) {
        const w = s.wind, txt = 'VIND ' + (w >= 0 ? '+' : '') + G.fmtNum(w, 1) + ' m/s';
        UI.text(ctx, txt, W / 2, sf.t + 22 * u, { size: 14 * u, weight: 800, align: 'center', color: w >= 0 ? '#9effa8' : '#ffb0a0' });
        if (s.edgeSpeed > 0) UI.text(ctx, G.fmtNum(s.edgeSpeed * 3.6, 1) + ' km/t', W / 2, sf.t + 42 * u, { size: 13 * u, weight: 700, align: 'center', color: '#c8d4ff' });
      }
      // the distance after landing
      if (this.distPop) {
        const d = this.distPop;
        d.t += 1 / 60;
        const a = G.clamp(d.t * 3, 0, 1);
        const size = 64 * u * (1 + 0.25 * Math.max(0, 1 - d.t * 4));
        UI.text(ctx, G.fmtNum(d.dist, 1) + ' m', W / 2, Hh * 0.4, { size, weight: 900, align: 'center', color: d.fall ? '#ffb0a0' : d.dist >= H.K ? '#ffe08a' : '#ffffff', alpha: a, sd: 3 });
      }
      for (const p of this.pops) {
        const a = p.out != null ? Math.max(0, (p.life - p.t) / 0.18) * 0.7 : Math.min(1, p.t * 6, (p.life - p.t) * 3);
        const up = p.out != null ? (p.t - p.out) * 160 * u : 0;
        UI.text(ctx, p.text, W / 2, Hh * p.y - p.t * 10 * u - up, { size: UI.fitSize(ctx, p.text, p.size * u, W - 30 * u, 900), weight: 900, align: 'center', color: p.col, alpha: a, spacing: 1.5, sd: 2 });
      }
    }
    // the demo finger position for the scene (bottom centre)
    fingers() { return [{ x: G.W / 2, y: G.H * 0.4, down: this.sim.hold, since: this.finger.since, label: this.sim.phase === 'inrun' ? 'TRYKK PÅ KANTEN' : this.sim.phase === 'air' ? (this.sim.prep ? 'TRYKK: TELEMARK' : this.sim.hold ? 'HOLD' : 'SLIPP') : '' }]; }
  }
  G.HoppRun = HoppRun;
  G.hoppGroundY = groundY;
})();
