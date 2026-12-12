'use strict';
/* SKISKYTING view: a floodlit forest track seen from the side (rolling terrain, spectators with flags and
   cowbells on the hills, the stadium with the range), the leader's ghost, and at the range a first-person
   view through the sight (the targets sway under a fixed crosshair). Penalty loops are skied past the
   stadium. */
(function () {
  const G = window.G;
  const BI = G.BIATHLON;
  const TAU = Math.PI * 2;

  class BiathlonRun {
    constructor(o) {
      this.o = o;
      this.seat = o.seat;
      this.human = !!o.human && !o.demo;
      this.demo = !!o.demo;
      this.sim = new G.BiathlonSim({ seed: o.seed || 1 });
      this.bot = this.human ? null : new G.BiathlonBot(this.sim, o.level, (o.seed || 1) * 5 + 1, o.skill || 0);
      this.look = G.lookOf(this.seat, 'xc', this.seat + 1);
      this.ghost = o.ghost || null;
      this.ghostLook = this.ghost ? G.lookOf(this.ghost.seat, 'xc', this.ghost.seat + 1) : null;
      this.cam = { x: 0, y: 0, ppm: 60 };
      this.t = 0; this.parts = new G.Particles(260); this.snow = new G.Snowfall(70);
      this.pops = []; this.doneT = 0; this.scopeA = 0; this.flash = 0; this.wrapFade = 0; this.cheerT = 0; this.crowdFrame = 0;
      this.ring = { since: 9 }; this.shotFx = [];
      this.attractLen = 14; this.demoLen = 10;
      if (this.demo) this.demoSkip();
      this.lastLoopDone = 0;
    }
    // the demo alternates: skiing on the flat/downhill, or the range
    demoSkip() {
      const s = this.sim, b = this.bot;
      const toRange = Math.random() < 0.5 && !this.o.attract;
      let n = 0;
      while (n < 120 * 60 && !(toRange ? s.phase === 'range' : s.phase === 'ski' && s.s > 75)) { b.update(); s.step(1 / 120); n++; }
      this.cam.x = s.s; this.cam.y = BI.e(s.s);
      this.demoLen = toRange ? 13 : 8;
    }
    get done() { return this.sim.phase === 'fin' && this.doneT > 2; }
    results() { const s = this.sim; return [{ seat: this.seat, time: s.time, misses: s.misses, shots: s.shots.slice(), trace: s.trace }]; }
    // ---------- input ----------
    down(ptr) {
      ptr.zone = 'bi';
      const foot = ptr.x < G.W / 2 ? 0 : 1;
      this.sim.press(foot);
      this.sim.setHeld(G.input.held('bi') + this.keysHeld());
      this.ring.since = 0;
    }
    up(ptr) { if (ptr.zone === 'bi') this.sim.setHeld(G.input.held('bi') + this.keysHeld()); }
    keysHeld() { const K = G.PLAY_KEYS; let n = 0; for (const c of K.a.concat(K.b, K.hold)) if (G.input.keys.has(c)) n++; return n; }
    key(code, down) {
      const K = G.PLAY_KEYS;
      const foot = K.a.includes(code) ? 0 : K.b.includes(code) ? 1 : K.hold.includes(code) ? 2 : -1;
      if (foot < 0) return;
      if (down) { if (foot < 2 || this.sim.phase === 'range') this.sim.press(foot === 2 ? 0 : foot); this.ring.since = 0; }
      this.sim.setHeld(this.keysHeld() + G.input.held('bi'));
    }
    releaseAll() { this.sim.setHeld(0); }

    // a new word replaces the one on screen (which fades out upwards) instead of landing on top of it
    pop(text, col, size, life) {
      for (const p of this.pops) if (p.out == null) { p.out = p.t; p.life = Math.min(p.life, p.t + 0.18); }
      this.pops.push({ text, col: col || '#ffffff', size: size || 24, t: 0, life: life || 1.2 });
      if (this.pops.length > 4) this.pops.shift();
    }
    worldX(s, mode, lp) { return mode === 'loop' ? BI.RANGE + lp : s; }
    update(dt) {
      this.t += dt;
      const s = this.sim;
      if (this.bot) this.bot.update();
      s.update(dt);
      if (s.phase === 'fin') this.doneT += dt;
      for (const e of s.events) this.onEvent(e);
      s.events.length = 0;
      const inRange = s.phase === 'range' && !(s.aim.phase === 'down' && s.aim.pt < 0.5);
      this.scopeA += ((inRange ? 1 : 0) - this.scopeA) * Math.min(1, dt * 5);
      // camera follows the skier along the track
      const x = this.worldX(s.s, s.mode(), s.loopProg);
      const base = Math.min(G.W / 15, G.H / 8.5) * (G.portrait ? 1.2 : 1);
      const c = this.cam;
      if (this.wrapFade > 0) this.wrapFade -= dt;
      if (Math.abs(x - c.x) > 25) { c.x = x; this.wrapFade = 0.35; }
      c.x += (x + 3.5 - c.x) * (1 - Math.exp(-dt * 5));
      c.y += (BI.e(Math.min(s.s + 3, 430)) + 0.9 - c.y) * (1 - Math.exp(-dt * 3));
      c.ppm += (base - c.ppm) * (1 - Math.exp(-dt * 2));
      this.parts.update(dt);
      this.snow.update(dt, s.v * c.ppm * 0.12, 0);
      for (const p of this.pops) p.t += dt;
      this.pops = this.pops.filter((p) => p.t < p.life);
      this.ring.since += dt;
      if (this.flash > 0) this.flash -= dt;
      for (const f of this.shotFx) f.t += dt;
      this.shotFx = this.shotFx.filter((f) => f.t < 1.2);
      if (this.cheerT > 0) { this.cheerT -= dt; this.crowdFrame = Math.floor(this.t * 5) % 2; } else this.crowdFrame = 0;
      if (!this.demo) {
        G.audio.amb({ snow: s.phase === 'ski' || s.phase === 'loop' ? G.clamp(s.v / 10, 0, 1) * (s.tuck ? 1 : 0.6) : 0, wind: s.tuck ? G.clamp(s.v / 14, 0, 1) * 0.6 : 0 });
        G.audio.crowd(s.phase === 'range' ? 0.18 : 0.35 + (s.s > 170 && s.s < 230 ? 0.25 : 0));
        // the heartbeat at the range
        if (s.phase === 'range') {
          this.beatT = (this.beatT || 0) - dt;
          if (this.beatT <= 0) { this.beatT = 60 / s.hr; G.audio.sfx('heart', 0.5, G.clamp((s.hr - 70) / 110, 0.15, 1)); }
        }
      }
    }
    onEvent(e) {
      const s = this.sim, A = G.audio, snd = !this.demo;
      switch (e.type) {
        case 'go': if (snd) { A.sfx('beep', 0.5, 1); A.cheer(0.4, false); } break;
        case 'push':
          if (snd) A.sfx('stride', e.foot ? 0.6 : 0.4, 0.4 + e.q * 0.6);
          this.parts.burst(s.s - 0.5, BI.e(s.s), 2, { sp: 1.5, vx: -1, vy: 1, life: 0.4, s: 0.18, kind: 'snow', g: -6 });
          if (this.human && e.perfect && this.ring.since < 0.05) { /* quiet: no pop for every stride */ }
          break;
        case 'slip': if (snd) A.sfx('slip', 0.5); if (this.human) this.pop('FOR FORT!', '#ffb070', 22); break;
        case 'wrong': if (this.human) this.pop('ANNEN FOT!', '#ffb070', 20); break;
        case 'range': if (snd) { A.sfx('reload'); A.cheer(0.35, false); } if (this.human) this.pop('SKYTEBANEN', '#dfe6ff', 26, 1.4); break;
        case 'ready': if (snd && e.j === 0) A.sfx('breath'); break;
        case 'shot':
          if (snd) { A.sfx('rifle'); A.sfx(e.hit ? 'hit' : 'miss'); }
          this.flash = 0.12;
          this.shotFx.push({ j: e.j, hit: e.hit, t: 0, x: s.aim.lastX, y: s.aim.lastY });
          if (this.human) G.vibrate(e.hit ? 25 : [15, 30, 15]);
          if (snd && e.hit && s.shots.length === 5 && s.misses === 0) setTimeout(() => A.cheer(0.9, true), 300);
          break;
        case 'leave':
          if (this.human || this.o.attract == null) this.pop(e.misses ? e.misses + ' STRAFFERUNDE' + (e.misses > 1 ? 'R' : '') : 'FULLT HUS!', e.misses ? '#ffb070' : '#9effa8', 30, 2.2);
          if (snd && !e.misses) A.cheer(0.9, true);
          break;
        case 'loop': if (snd) A.sfx('tick'); break;
        case 'finish': if (snd) A.cheer(0.8, true); this.cheerT = 3; this.pop(G.fmtTime(e.time, 1), '#ffe08a', 40, 3); break;
        default: break;
      }
    }

    // ---------- drawing ----------
    render(ctx) {
      if (this.scopeA < 0.99) this.renderTrack(ctx);
      if (this.scopeA > 0.01) {
        if (this.scopeA < 0.99) ctx.globalAlpha = this.scopeA;
        this.renderRange(ctx);
        ctx.globalAlpha = 1;
      }
      if (this.flash > 0) { ctx.fillStyle = `rgba(255,240,210,${this.flash * 2})`; ctx.fillRect(0, 0, G.W, G.H); }
      if (this.wrapFade > 0) { ctx.fillStyle = `rgba(230,240,255,${this.wrapFade * 2})`; ctx.fillRect(0, 0, G.W, G.H); }
      if (!this.hideHud) this.drawHud(ctx);
    }
    renderTrack(ctx) {
      const W = G.W, H = G.H, c = this.cam, s = this.sim, ppm = c.ppm, t = this.t;
      const X = (x) => W / 2 + (x - c.x) * ppm, Y = (y) => H * 0.7 - (y - c.y) * ppm;
      const hz = H * 0.5;
      G.backdrop(ctx, { horizon: hz, camX: c.x * 10, camY: -c.y * 12, town: false, seed: 2, aurora: 1, forestF: 0.45 });
      const xl = c.x - W / 2 / ppm - 3, xr = c.x + W / 2 / ppm + 3;
      const band = 0.9 * ppm;
      // spruces behind the track
      const slot = 4.2;
      for (let i = Math.floor(xl / slot) - 1; i <= Math.ceil(xr / slot) + 1; i++) {
        if (G.hash(i, 31) < 0.3) continue;
        const x = i * slot + G.hash(i, 32) * 2, h = 5 + G.hash(i, 33) * 5;
        const img = G.art.prop('btree|' + (i % 4 + 4) % 4, 4 * 45, 10 * 45, (x2, w, hh) => G.art.spruce(x2, w / 2, hh, hh * 0.96, 700 + ((i % 4 + 4) % 4), { col: '#173248', dark: '#0f2236', snow: '#d4e0f4' }));
        const sc = h / 10;
        ctx.drawImage(img, X(x) - 2 * ppm * sc, Y(BI.e(x) + 0.2) - band - 10 * ppm * sc, 4 * ppm * sc, 10 * ppm * sc);
      }
      this.drawStadium(ctx, X, Y, ppm, band, xl, xr);
      this.drawFans(ctx, X, Y, ppm, band, xl, xr);
      // the ground: groomed band on top, near side below
      const step = Math.max(0.8, 20 / ppm);
      const g = ctx.createLinearGradient(0, H * 0.4, 0, H);
      g.addColorStop(0, '#a8b8e2'); g.addColorStop(1, '#6a7ab0');
      let px = null, py = null;
      for (let x = Math.floor(xl / step) * step; x <= xr + step; x += step) {
        const sx = X(x), sy = Y(BI.e(x));
        if (px != null) {
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(sx + 0.7, sy); ctx.lineTo(sx + 0.7, H + 2); ctx.lineTo(px, H + 2); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#eef3fc';
          ctx.beginPath(); ctx.moveTo(px, py - band); ctx.lineTo(sx + 0.7, sy - band); ctx.lineTo(sx + 0.7, sy + 0.5); ctx.lineTo(px, py + 0.5); ctx.closePath(); ctx.fill();
          // classic tracks as two thin quads in the band
          ctx.fillStyle = 'rgba(120,140,190,0.35)';
          for (const f of [0.3, 0.42]) { ctx.beginPath(); ctx.moveTo(px, py - band * f); ctx.lineTo(sx + 0.7, sy - band * f); ctx.lineTo(sx + 0.7, sy - band * f + 2); ctx.lineTo(px, py - band * f + 2); ctx.closePath(); ctx.fill(); }
        }
        px = sx; py = sy;
      }
      // distance boards every 50 m
      for (let d = 50; d <= 400; d += 50) {
        const x = d;
        if (x < xl || x > xr) continue;
        const b = G.art.prop('kmb|' + d + '|' + G.pq(ppm), 1.6 * G.pq(ppm), 0.8 * G.pq(ppm), (x2, w, h) => { x2.fillStyle = '#1f4fb0'; x2.fillRect(0, 0, w, h); x2.fillStyle = '#fff'; x2.font = `900 ${h * 0.6}px Arial`; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText((d > 200 ? d - 200 : d) + ' m', w / 2, h / 2 + 1); });
        ctx.fillStyle = '#3a3a48'; ctx.fillRect(X(x) - 1, Y(BI.e(x)) - band - 1.6 * ppm, 2, 1.6 * ppm);
        ctx.drawImage(b, X(x) - 0.8 * ppm, Y(BI.e(x)) - band - 2.2 * ppm, 1.6 * ppm, 0.8 * ppm);
      }
      // the ghost (leader) and the skier
      if (this.ghost && s.t0 != null) {
        const gt = G.BiathlonSim.ghostAt(this.ghost.trace, s.t - s.t0);
        if (gt && gt.mode !== 'fin') {
          const gx = this.worldX(gt.s, gt.mode, gt.lp);
          if (gx > xl - 2 && gx < xr + 2) this.drawSkier(ctx, X, Y, ppm, band, gx, gt.mode === 'range' ? 'stand' : 'ski', this.ghostLook, 0.32, s.t * 2.2);
        }
      }
      const sx = this.worldX(s.s, s.mode(), s.loopProg);
      this.drawSkier(ctx, X, Y, ppm, band, sx, s.phase === 'range' ? 'stand' : s.tuck ? 'tuck' : 'ski', this.look, 1, null);
      this.parts.draw(ctx, (x, y) => [X(x), Y(y) - band * 0.5], ppm);
      // spruces in front (near side), low
      const fs = 9;
      for (let i = Math.floor(xl / fs) - 1; i <= Math.ceil(xr / fs) + 1; i++) {
        if (G.hash(i, 41) < 0.72) continue;
        const x = i * fs + G.hash(i, 42) * 4, h = 2.6 + G.hash(i, 43) * 1.6;
        const img = G.art.prop('ftree|' + (i % 3 + 3) % 3, 4 * 45, 10 * 45, (x2, w, hh) => G.art.spruce(x2, w / 2, hh, hh * 0.96, 800 + ((i % 3 + 3) % 3), { col: '#0c1e30', dark: '#061424', snow: '#b8c8e8', trunk: '#050a12' }));
        const sc = h / 10;
        ctx.drawImage(img, X(x) - 2 * ppm * sc * 1.2, Y(BI.e(x)) + 3.6 * ppm - 10 * ppm * sc, 4 * ppm * sc * 1.2, 10 * ppm * sc);
      }
      this.snow.draw(ctx, 0.75);
      void t;
    }
    drawSkier(ctx, X, Y, ppm, band, x, mode, look, alpha, phT) {
      const s = this.sim;
      let P;
      if (mode === 'tuck') P = G.poses.xc(0, true);
      else if (mode === 'stand') P = G.poses.xc(0.25, false);
      else {
        const T = BI.T(s.v);
        const ph = phT != null ? phT % 1 : ((s.pushes + G.clamp((s.t - s.lastPush) / T, 0, 1)) / 2) % 1;
        P = G.poses.xc(ph, false);
      }
      const K = 1.25, sl = BI.slope(x), rot = Math.atan(sl) * -1;
      const e = G.fig.side(P, look, ppm * K);
      const foot = G.figFootY(P, 0.1) * ppm * K;
      const gx = X(x), gy = Y(BI.e(x)) - band * 0.55;
      if (alpha < 1) ctx.globalAlpha = alpha;
      else { ctx.globalAlpha = 0.5; ctx.drawImage(G.art.spr.shadow, gx - 1.2 * ppm, gy - 0.15 * ppm, 2.4 * ppm, 0.35 * ppm); ctx.globalAlpha = 1; }
      G.fig.draw(ctx, e, gx - Math.sin(rot) * foot, gy - Math.cos(rot) * foot, rot);
      ctx.globalAlpha = 1;
      if (alpha === 1) this.skierScreen = [gx, gy - foot * 1.9];
    }
    drawStadium(ctx, X, Y, ppm, band, xl, xr) {
      // stands with crowd, the range building and the penalty loop banner around the range (s 180-245)
      const x0 = 176, x1 = 250;
      if (xr < x0 || xl > x1) return;
      const ref = 26, bw = 18, bh = 5;
      for (let bx = x0; bx < x1; bx += bw) {
        if (bx + bw < xl || bx > xr) continue;
        const img = G.art.prop('bcrowd|' + bx + '|' + this.crowdFrame, bw * ref, bh * ref, (x, w, h) => G.art.paintCrowd(x, 0, w, h, { seed: 900 + bx, rows: 4 }, this.crowdFrame));
        ctx.drawImage(img, X(bx), Y(0) - band - bh * ppm - 1.4 * ppm, bw * ppm, bh * ppm);
      }
      // boards in front of the stands
      for (let bx = x0, i = 0; bx < x1; bx += 6, i++) {
        if (bx + 6 < xl || bx > xr) continue;
        const ad = i % 4 === 1 ? ['STRAFFERUNDE', '#d22a3a', '#ffffff'] : i % 4 === 3 ? ['SKYTEBANE', '#1a1a20', '#ffe08a'] : G.art.ADS[(i * 2) % G.art.ADS.length];
        ctx.drawImage(G.art.board(ad[0], 6 * 24, 1 * 24, ad[1], ad[2]), X(bx), Y(BI.e(bx)) - band - 1.1 * ppm, 6 * ppm, 1 * ppm);
      }
      // flags
      for (let bx = x0 + 3, i = 0; bx < x1; bx += 9, i++) {
        if (bx < xl || bx > xr) continue;
        G.art.flag(ctx, i % 2 ? 'no' : G.SEATS[i % 4].col, X(bx), Y(0) - band - 6.2 * ppm, 4.8 * ppm, 1.8 * ppm, this.t, i);
      }
      // the shooting mats with the range sign at s = 200
      if (X(200) > -200 && X(200) < G.W + 200) {
        const img = G.art.prop('rangehut|' + G.pq(ppm), 8 * G.pq(ppm), 4 * G.pq(ppm), (x, w, h) => {
          x.fillStyle = '#4a3226'; x.fillRect(0, h * 0.3, w, h * 0.7);
          x.fillStyle = '#eef4ff'; x.fillRect(-2, h * 0.24, w + 4, h * 0.1);
          x.fillStyle = '#ffe08a'; x.font = `900 ${h * 0.22}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SKYTEBANE', w / 2, h * 0.55);
          for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#d8283a' : '#f2f2f2'; x.fillRect(w * 0.06 + i * w * 0.15, h * 0.75, w * 0.1, h * 0.12); }
        });
        ctx.drawImage(img, X(196), Y(0) - band - 4 * ppm, 8 * ppm, 4 * ppm);
      }
    }
    drawFans(ctx, X, Y, ppm, band, xl, xr) {
      // groups of spectators on the hills (where it hurts most), with torches
      for (const fx of [45, 62, 155, 250, 262, 355]) {
        if (fx < xl - 8 || fx > xr + 8) continue;
        const ref = 26, bw = 9, bh = 2.6;
        const img = G.art.prop('fans|' + fx + '|' + this.crowdFrame, bw * ref, bh * ref, (x, w, h) => G.art.paintCrowd(x, 0, w, h, { seed: 1200 + fx, rows: 2, stand: false }, this.crowdFrame));
        ctx.drawImage(img, X(fx - bw / 2), Y(BI.e(fx)) - band - bh * ppm * 0.92, bw * ppm, bh * ppm);
        G.art.torch(ctx, X(fx + bw / 2 + 0.6), Y(BI.e(fx + 5)) - band + 2, 1.8 * ppm, this.t, fx);
        G.art.flag(ctx, 'no', X(fx - bw / 2 - 0.4), Y(BI.e(fx - 5)) - band - 2.6 * ppm, 2.6 * ppm, 1.3 * ppm, this.t, fx);
      }
    }
    // ---------- the range through the sight ----------
    renderRange(ctx) {
      const W = G.W, H = G.H, s = this.sim, A = s.aim, u = G.u;
      const R = Math.min(W, H) * 0.4;                // the scope radius
      const Rt = R * 0.16;                           // a target's radius on screen
      const gap = Rt * 3.3;
      // world offset: the aimed target sits at the crosshair when the sway is zero
      const j = Math.min(4, A.j), jj = A.phase === 'move' ? G.lerp(j - 1, j, G.smooth(A.pt / 0.3)) : j;
      const ox = W / 2 - (jj - 2) * gap - A.x * Rt, oy = H / 2 - A.y * Rt;
      // background: night forest behind the range, lit snow, the target frame
      ctx.fillStyle = '#0a1430'; ctx.fillRect(0, 0, W, H);
      const bg = G.art.prop('rangebg|' + Math.round(R), R * 6, R * 3, (x, w, h) => {
        const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a1638'); g.addColorStop(0.55, '#1a2c5c'); g.addColorStop(0.56, '#c8d6f0'); g.addColorStop(1, '#8a9cc8');
        x.fillStyle = g; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 40; i++) G.art.spruce(x, (i / 40) * w + (G.hash(i, 3) - 0.5) * 30, h * 0.56, h * (0.14 + G.hash(i, 4) * 0.12), 300 + i, { col: '#102438', dark: '#0a1828', snow: '#8a9cc8' });
        x.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 4; i++) { x.globalAlpha = 0.5; x.drawImage(G.art.spr.pool, w * (0.12 + i * 0.25) - 160, h * 0.5, 320, h * 0.5); }
        x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
      });
      ctx.drawImage(bg, ox - R * 3 + 2 * gap * 0, oy - R * 1.65, R * 6, R * 3);
      // the target frame
      const fw = gap * 5.2, fh = Rt * 3.4;
      const frame = G.art.prop('tframe|' + Math.round(Rt), fw, fh, (x, w, h) => {
        x.fillStyle = '#1f4a2a'; x.fillRect(0, 0, w, h);
        x.fillStyle = '#f2f2ee'; x.fillRect(w * 0.02, h * 0.12, w * 0.96, h * 0.76);
        x.fillStyle = '#1f4a2a'; x.fillRect(0, h * 0.88, w, h * 0.12);
        x.fillStyle = '#ffffff'; x.font = `900 ${h * 0.09}px Arial`; x.textAlign = 'center';
        for (let i = 0; i < 5; i++) x.fillText(String(i + 1), w / 2 + (i - 2) * gap, h * 0.1);
      });
      const fx = ox - fw / 2, fy = oy - fh / 2;
      ctx.drawImage(frame, fx, fy, fw, fh);
      for (let i = 0; i < 5; i++) {
        const tx = ox + (i - 2) * gap, ty = oy;
        const hit = s.shots[i];
        ctx.fillStyle = '#16161c';
        G.ui.fillRR(ctx, tx - Rt, ty - Rt, Rt * 2, Rt * 2, Rt, '#16161c');
        if (hit === true) {
          // the white flap snaps over the black disc
          const fxs = this.shotFx.find((f) => f.j === i);
          const k = fxs ? G.clamp(fxs.t / 0.12, 0, 1) : 1;
          G.ui.fillRR(ctx, tx - Rt * 1.02, ty - Rt * 1.02 * k, Rt * 2.04, Rt * 2.04 * k, Rt, '#ffffff');
        }
      }
      // misses: a puff of snow where the bullet went
      for (const f of this.shotFx) {
        if (f.hit) continue;
        const px = ox + (f.j - 2) * gap + f.x * Rt, py = oy + f.y * Rt;
        ctx.globalAlpha = 1 - f.t / 1.2; ctx.drawImage(G.art.spr.puff, px - Rt * 0.6, py - Rt * 0.6, Rt * 1.2, Rt * 1.2); ctx.globalAlpha = 1;
      }
      // the scope: dark outside the circle (a cached ring mask and four rects), crosshair
      const mask = G.art.prop('scope|' + Math.round(R), R * 2 + 4, R * 2 + 4, (x, w) => {
        x.fillStyle = '#03050c'; x.fillRect(0, 0, w, w);
        x.globalCompositeOperation = 'destination-out';
        const gg = x.createRadialGradient(w / 2, w / 2, R * 0.86, w / 2, w / 2, R);
        gg.addColorStop(0, 'rgba(0,0,0,1)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = gg; x.beginPath(); x.arc(w / 2, w / 2, R, 0, TAU); x.fill();
        x.globalCompositeOperation = 'source-over';
        // crosshair
        x.fillStyle = 'rgba(10,10,14,0.9)';
        x.fillRect(w / 2 - R, w / 2 - 1.2, R * 0.78, 2.4); x.fillRect(w / 2 + R * 0.22, w / 2 - 1.2, R * 0.78, 2.4);
        x.fillRect(w / 2 - 1.2, w / 2 + R * 0.22, 2.4, R * 0.78); x.fillRect(w / 2 - 1.2, w / 2 - R, 2.4, R * 0.78);
        x.lineWidth = 2; x.strokeStyle = 'rgba(10,10,14,0.85)'; x.beginPath(); x.arc(w / 2, w / 2, R * 0.2, 0, TAU); x.stroke();
        x.fillStyle = '#d82020'; x.beginPath(); x.arc(w / 2, w / 2, 2.5, 0, TAU); x.fill();
      });
      const mx = W / 2 - R - 2, my = H / 2 - R - 2;
      ctx.drawImage(mask, mx, my, R * 2 + 4, R * 2 + 4);
      ctx.fillStyle = '#03050c';
      ctx.fillRect(0, 0, W, my + 1); ctx.fillRect(0, my + R * 2 + 3, W, H); ctx.fillRect(0, my, mx + 1, R * 2 + 4); ctx.fillRect(mx + R * 2 + 3, my, W, R * 2 + 4);
      // breath: how settled the sight is
      if (A.phase === 'aim' && A.holding) {
        const k = G.clamp(A.holdT / 3, 0, 1.4);
        const bw = R * 1.2, bx = W / 2 - bw / 2, by = H / 2 + R + 18 * u;
        G.ui.fillRR(ctx, bx, by, bw, 10 * u, 5 * u, 'rgba(255,255,255,0.18)');
        G.ui.fillRR(ctx, bx, by, bw * Math.min(1, k), 10 * u, 5 * u, k < 0.95 ? '#7dffa0' : '#ff8a6a');
      }
    }
    drawHud(ctx) {
      const u = G.u, W = G.W, H = G.H, s = this.sim, sf = G.safe, UI = G.ui;
      // clock
      const tt = s.t0 != null ? (s.time != null ? s.time : s.t - s.t0) : 0;
      if (!this.o.attract) UI.text(ctx, G.fmtTime(tt, 1), W / 2, sf.t + 30 * u, { size: 32 * u, weight: 900, align: 'center', sd: 2 });
      if (s.phase === 'ready' && !this.demo) G.banner(ctx, 'KLAR …', H * 0.3, { size: 30, color: '#ffe08a' });
      // shots (5 discs) and heart rate
      const y = sf.t + 64 * u;
      for (let i = 0; i < 5; i++) {
        const x = W / 2 + (i - 2) * 22 * u, v = s.shots[i];
        G.ui.fillRR(ctx, x - 9 * u, y - 9 * u, 18 * u, 18 * u, 9 * u, 'rgba(255,255,255,0.35)');
        G.ui.fillRR(ctx, x - 7 * u, y - 7 * u, 14 * u, 14 * u, 7 * u, v === true ? '#ffffff' : v === false ? '#e8403a' : '#14161e');
      }
      const hrX = W / 2 + 72 * u;
      const beat = 1 + 0.18 * Math.exp(-(((this.t * s.hr / 60) % 1) * 7));
      const heart = G.art.prop('heart|' + Math.round(20 * u), 20 * u, 18 * u, (x, w, h) => {
        x.fillStyle = '#ff4a5a'; x.beginPath(); x.moveTo(w / 2, h * 0.95); x.bezierCurveTo(-w * 0.1, h * 0.45, w * 0.15, -h * 0.15, w / 2, h * 0.28); x.bezierCurveTo(w * 0.85, -h * 0.15, w * 1.1, h * 0.45, w / 2, h * 0.95); x.fill();
      });
      ctx.drawImage(heart, hrX - 10 * u * beat, y - 9 * u * beat, 20 * u * beat, 18 * u * beat);
      UI.text(ctx, String(Math.round(s.hr)), hrX + 14 * u, y + 1, { size: 16 * u, weight: 900, color: s.hr > 160 ? '#ff8a7a' : s.hr > 130 ? '#ffe08a' : '#dfe6ff' });
      // ghost gap
      if (this.ghost && s.t0 != null && s.phase !== 'fin' && !this.demo) {
        const name = G.SEATS[this.ghost.seat].name;
        UI.text(ctx, 'SPØKELSE: ' + name + ' ' + G.fmtTime(this.ghost.value, 1), W / 2, y + 24 * u, { size: 12 * u, weight: 800, align: 'center', color: '#c8d4ff', shadow: false });
      }
      if (s.phase === 'loop') G.banner(ctx, 'STRAFFERUNDE ' + (s.loopDone + 1) + ' / ' + s.misses, H * 0.24, { size: 22, color: '#ffb070' });
      // pops
      for (const p of this.pops) {
        const a = p.out != null ? Math.max(0, (p.life - p.t) / 0.18) * 0.7 : Math.min(1, p.t * 6, (p.life - p.t) * 3);
        const up = p.out != null ? (p.t - p.out) * 160 * u : 0;
        UI.text(ctx, p.text, W / 2, H * 0.36 - p.t * 12 * u - up, { size: UI.fitSize(ctx, p.text, p.size * u, W - 30 * u, 900), weight: 900, align: 'center', color: p.col, alpha: a, spacing: 1.5, sd: 2 });
      }
      if (!this.human) return;
      // control cues
      const sl = s.slopeHere();
      let cue = '';
      if (s.phase === 'range') {
        const A = s.aim;
        cue = A.phase === 'aim' ? (A.holding ? (A.holdT > 3 ? 'SKYT NÅ!' : 'SLIPP = SKUDD') : 'TRYKK OG HOLD') : '';
      } else if (s.phase === 'ski' || s.phase === 'loop') {
        if (s.auto) cue = 'TRYKK V – H – V – H';
        else if (sl < -0.05 && s.v > 6 && !s.tuck) cue = 'HOLD = HUK!';
        else if (s.leg === 1 && s.s > BI.RANGE - 30 && s.hr > 135) cue = 'ROLIG – SENK PULSEN';
      }
      if (cue) UI.text(ctx, cue, W / 2, H - sf.b - 40 * u, { size: 22 * u, weight: 900, align: 'center', color: '#ffe08a', alpha: 0.75 + 0.25 * Math.sin(this.t * 8), sd: 2 });
      // foot pads while skiing
      if ((s.phase === 'ski' || s.phase === 'loop') && this.scopeA < 0.5) {
        const R = 38 * u, py = H - sf.b - R - 70 * u;
        const T = BI.T(s.v), ph = (s.t - s.lastPush) / T;
        [0, 1].forEach((foot) => {
          const next = s.lastFoot < 0 || s.lastFoot !== foot;
          const px = foot ? W - sf.r - R - 24 * u : sf.l + R + 24 * u;
          G.ui.fillRR(ctx, px - R, py - R, R * 2, R * 2, R, next ? G.rgba(G.SEATS[this.seat].col, 0.7) : 'rgba(40,60,120,0.4)');
          UI.text(ctx, foot ? 'H' : 'V', px, py + 2, { size: R * 0.7, weight: 900, align: 'center' });
          if (next && s.lastFoot >= 0 && ph < 1.3) {
            const rr = R * (1 + Math.max(0, 1 - ph) * 1.1), ok = Math.abs(ph - 1) < 0.15;
            const ring = G.art.prop('bring|' + (ok ? 1 : 0) + '|' + Math.round(R), R * 2.4, R * 2.4, (x, ww) => { x.lineWidth = Math.max(3, R * 0.1); x.strokeStyle = ok ? '#7dffa0' : '#ffffff'; x.beginPath(); x.arc(ww / 2, ww / 2, R * 1.1, 0, TAU); x.stroke(); });
            const sc = rr / (R * 1.1);
            ctx.drawImage(ring, px - R * 1.2 * sc, py - R * 1.2 * sc, R * 2.4 * sc, R * 2.4 * sc);
          }
        });
      }
    }
    fingers() {
      const s = this.sim, W = G.W, H = G.H;
      if (s.phase === 'range') { const A = s.aim; return [{ x: W * 0.78, y: H * 0.42, down: !!A.holding, since: A.holding ? A.holdT : null, label: A.phase === 'aim' ? (A.holding ? 'SLIPP = SKUDD' : 'TRYKK OG HOLD') : '' }]; }
      if (s.tuck) return [{ x: W * 0.5, y: H * 0.42, down: true, since: null, label: 'HOLD = HUK' }];
      return [{ x: s.lastFoot === 0 ? W * 0.25 : W * 0.75, y: H * 0.42, down: s.t - s.lastPush < 0.12, since: s.t - s.lastPush, label: 'V – H – V – H' }];
    }
  }
  G.BiathlonRun = BiathlonRun;
})();
