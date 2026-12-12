'use strict';
/* SLALÅM view: a floodlit slope seen from behind and above the skier, drawn with a simple perspective
   (the slope is a plane; stripes across it every few metres give the speed, like the old road racers).
   Gates (pairs of red/blue poles with panels), safety nets, spruces, lamps, the valley with the town below
   the horizon, and the finish arch with the crowd. Hold left / right = carve; both = snowplough. */
(function () {
  const G = window.G;
  const SL = G.SLALOM;
  const BACK = 8.5, CAMH = 3.4;

  class SlalomRun {
    constructor(o) {
      this.o = o;
      this.seat = o.seat;
      this.human = !!o.human && !o.demo;
      this.demo = !!o.demo;
      this.course = o.course || G.makeSlalomCourse(o.seed || 1);
      this.sim = new G.SlalomSim({ course: this.course });
      this.bot = this.human ? null : new G.SlalomBot(this.sim, o.level, (o.seed || 1) * 3 + 2, o.skill || 0);
      this.look = G.lookOf(this.seat, 'alp', this.seat + 1);
      this.ghost = o.ghost || null;
      this.ghostLook = this.ghost ? G.lookOf(this.ghost.seat, 'alp', this.ghost.seat + 1) : null;
      this.cam = { x: 0, z: -BACK, roll: 0 };
      this.t = 0; this.parts = new G.Particles(300); this.snow = new G.Snowfall(90);
      this.pops = []; this.doneT = 0; this.gateFx = []; this.cheerT = 0;
      this.attractLen = 13; this.demoLen = 9;
      if (this.demo && !o.attract) this.demoSkip(); else if (o.attract) this.demoSkip(true);
    }
    demoSkip(att) {
      const s = this.sim;
      let n = 0;
      const target = att ? 40 + Math.random() * 100 : 18;
      while (n < 120 * 30 && !(s.phase === 'run' && s.z > target)) { this.bot.update(1 / 120); s.step(1 / 120); n++; }
      this.cam.x = s.x * 0.8; this.cam.z = s.z - BACK;
    }
    get done() { return this.sim.phase === 'fin' && this.doneT > 2; }
    results() { const s = this.sim; return [{ seat: this.seat, time: s.time, raw: s.raw, missed: s.missed, trace: s.trace }]; }
    // ---------- input: hold left half / right half ----------
    down(ptr) { ptr.zone = ptr.x < G.W / 2 ? 'L' : 'R'; this.apply(); }
    up() { this.apply(); }
    key() { this.apply(); }
    apply() {
      const K = G.PLAY_KEYS;
      const L = G.input.held('L') > 0 || G.input.keyHeld(K.a), R = G.input.held('R') > 0 || G.input.keyHeld(K.b);
      const both = G.input.keyHeld(['ArrowDown', 'KeyS', 'Space']);
      this.sim.setInput(L || both, R || both);
    }
    releaseAll() { this.sim.setInput(false, false); }

    // a new word replaces the one on screen (which fades out upwards) instead of landing on top of it
    pop(text, col, size, life) {
      for (const p of this.pops) if (p.out == null) { p.out = p.t; p.life = Math.min(p.life, p.t + 0.18); }
      this.pops.push({ text, col: col || '#ffffff', size: size || 26, t: 0, life: life || 1.2 });
      if (this.pops.length > 4) this.pops.shift();
    }
    update(dt) {
      this.t += dt;
      const s = this.sim;
      if (this.bot) this.bot.update(dt);
      else if (this.human) this.apply();
      s.update(dt);
      if (s.phase === 'fin') this.doneT += dt;
      for (const e of s.events) this.onEvent(e);
      s.events.length = 0;
      const c = this.cam;
      c.x += (s.x * 0.85 - c.x) * (1 - Math.exp(-dt * 4));
      c.z = s.z - BACK;
      c.roll += (-s.steer * 0.045 - c.roll) * (1 - Math.exp(-dt * 5));
      // spray when carving
      if (s.phase === 'run' && Math.abs(s.steer) > 0.4 && s.v > 6) {
        const side = Math.sign(s.steer);
        this.parts.add({ x: s.x - side * 0.4, y: 0, z: s.z + 0.2, vx: -side * (2 + Math.random() * 2), vy: 2 + Math.random() * 2, vz: s.v * 0.3, life: 0.5, s: 0.25, kind: 'snow', g: -9 });
        if (!this.demo) G.audio.sfx('carve', 0.5 + side * 0.2, Math.abs(s.steer));
      }
      for (const p of this.parts.p) { if (p.vz) p.z += p.vz * dt; }
      this.parts.update(dt);
      this.snow.wind = -s.v * Math.sin(s.th) * 12;
      this.snow.update(dt, 0, -s.v * 6);
      for (const p of this.pops) p.t += dt;
      this.pops = this.pops.filter((p) => p.t < p.life);
      for (const f of this.gateFx) f.t += dt;
      this.gateFx = this.gateFx.filter((f) => f.t < 0.8);
      if (this.cheerT > 0) this.cheerT -= dt;
      if (!this.demo) {
        G.audio.amb({ wind: G.clamp(s.v / 22, 0, 1) * (s.tuck ? 1 : 0.7), snow: s.phase === 'run' ? G.clamp(s.v / 18, 0, 1) * (0.4 + Math.abs(s.steer) * 0.6) : 0 });
        G.audio.crowd(0.2 + G.clamp((s.z - (this.course.zEnd - 90)) / 90, 0, 1) * 0.6);
      }
    }
    onEvent(e) {
      const s = this.sim, A = G.audio, snd = !this.demo;
      switch (e.type) {
        case 'go': if (snd) { A.sfx('beep', 0.5, 1); A.cheer(0.3, false); } break;
        case 'gate':
          this.gateFx.push({ i: e.i, ok: e.ok, t: 0 });
          if (e.ok) { if (snd) A.sfx('gate', 0.5); }
          else { if (snd) A.sfx('missgate', 0.5); if (!this.demo) this.pop('PORT BOMMET +' + SL.PEN + ' s', '#ff8a7a', 24, 1.4); if (this.human) G.vibrate([30, 30, 30]); }
          break;
        case 'pole': if (snd) A.sfx('pole', 0.5 + e.side * 0.3); break;
        case 'fence': if (snd) A.sfx('fence', e.x > 0 ? 0.85 : 0.15); if (this.human) G.vibrate(50); this.pop('NETTET!', '#ffb070', 24); break;
        case 'finish': if (snd) A.cheer(e.missed ? 0.6 : 1, true); this.cheerT = 3; if (!this.demo) this.pop(G.fmtTime(e.time), '#ffe08a', 44, 3); break;
        default: break;
      }
    }
    // ---------- drawing ----------
    render(ctx) {
      const W = G.W, H = G.H, c = this.cam, s = this.sim, C = this.course, t = this.t;
      const hz = H * (G.portrait ? 0.36 : 0.3);
      const f = H * (G.portrait ? 0.85 : 1.05);
      const P = (x, z, y) => { const d = Math.max(0.4, z - c.z); return [W / 2 + (f * (x - c.x)) / d, hz + (f * (CAMH - (y || 0))) / d, f / d]; };
      ctx.save();
      if (Math.abs(c.roll) > 0.001) {
        ctx.fillStyle = '#0a1638'; ctx.fillRect(0, 0, W, H);
        ctx.translate(W / 2, H * 0.7); ctx.rotate(c.roll); ctx.scale(1.06, 1.06); ctx.translate(-W / 2, -H * 0.7);
      }
      // backdrop above the horizon: the valley below with the town
      G.backdrop(ctx, { horizon: hz - H * 0.07, camX: c.x * 30 + 2000, camY: -40, town: true, seed: 3, forest: false });
      // the slope: base gradient from the horizon down
      // the slope ends in a lip ahead; beyond it, far below, the valley with the town
      const yTop = hz + 2;
      ctx.fillStyle = 'rgba(150,170,220,0.5)'; ctx.fillRect(-W * 0.2, yTop - 3, W * 1.4, 3);
      const g = ctx.createLinearGradient(0, yTop, 0, H);
      g.addColorStop(0, '#9eb0de'); g.addColorStop(0.35, '#d8e4f8'); g.addColorStop(1, '#f2f7ff');
      ctx.fillStyle = g; ctx.fillRect(-W * 0.2, yTop, W * 1.4, H - yTop + H * 0.2);
      // stripes across the course (speed), light pools, nets, trees, lamps: far to near
      const zFar = Math.min(c.z + 170, C.zEnd + 60), step = 3.5;
      const z0 = Math.floor((c.z + 1.2) / step) * step;
      const rows = [];
      for (let z = zFar - ((zFar - z0) % step); z >= z0; z -= step) rows.push(z);
      for (const z of rows) {
        const k = Math.floor(z / step);
        if (k % 2) continue;
        const a = P(-SL.FENCE, z), b = P(SL.FENCE, z), a2 = P(-SL.FENCE, z + step), b2 = P(SL.FENCE, z + step);
        ctx.fillStyle = 'rgba(120,145,200,0.13)';
        ctx.beginPath(); ctx.moveTo(a2[0], a2[1]); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(a[0], a[1]); ctx.closePath(); ctx.fill();
      }
      // a pair of ski grooves along the course centre line (the line of the gates)
      // spruces and lamps beside the course; nets; gates; ghost; far to near so nearer things cover farther ones
      const items = [];
      const ts = 7;
      for (let k = Math.floor((c.z + 2) / ts); k <= Math.floor(zFar / ts); k++) {
        for (const side of [-1, 1]) {
          if (G.hash(k, side > 0 ? 51 : 52) < 0.35) continue;
          const x = side * (SL.FENCE + 3 + G.hash(k, side > 0 ? 53 : 54) * 14), z = k * ts + G.hash(k, 55 + side) * 5;
          items.push({ z, kind: 'tree', x, h: 7 + G.hash(k, 57 + side) * 7, v: (k * 3 + (side > 0 ? 1 : 0)) % 4 });
        }
        if (k % 6 === 0) for (const side of [-1, 1]) items.push({ z: k * ts, kind: 'lamp', x: side * (SL.FENCE + 2.2) });
      }
      for (const gt of C.gates) if (gt.z > c.z + 0.6 && gt.z < zFar) items.push({ z: gt.z, kind: 'gate', g: gt });
      for (let z = Math.ceil((c.z + 1) / 6) * 6; z < zFar; z += 6) items.push({ z, kind: 'net' });
      if (C.zEnd > c.z && C.zEnd < zFar + 10) items.push({ z: C.zEnd, kind: 'finish' });
      for (let z = C.zEnd - 70; z < C.zEnd + 30; z += 10) if (z > c.z + 2 && z < zFar) for (const side of [-1, 1]) items.push({ z, kind: 'crowd', x: side * (SL.FENCE + 3.2), side });
      if (this.ghost && s.t0 != null) { const gh = G.SlalomSim.ghostAt(this.ghost.trace, s.t - s.t0); if (gh && gh.z > c.z + 1) items.push({ z: gh.z, kind: 'ghost', x: gh.x }); }
      items.sort((p, q) => q.z - p.z);
      // light pools first (under everything)
      ctx.globalCompositeOperation = 'lighter';
      for (const it of items) if (it.kind === 'lamp') {
        const p = P(it.x * 0.55, it.z + 4);
        const r = p[2] * 9;
        ctx.globalAlpha = 0.35; ctx.drawImage(G.art.spr.pool, p[0] - r, p[1] - r * 0.4, r * 2, r * 0.8);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      for (const it of items) this.drawItem(ctx, it, P, t);
      // the skier
      this.drawSkier(ctx, P);
      this.parts.draw(ctx, (x, y, q) => P(x, q.z || 0, y), 1);
      ctx.restore();
      this.snow.draw(ctx, 0.85);
      if (!this.hideHud) this.drawHud(ctx);
    }
    drawItem(ctx, it, P, t) {
      const s = this.sim;
      if (it.kind === 'tree') {
        const p = P(it.x, it.z), sc = p[2];
        if (p[0] < -200 || p[0] > G.W + 200) return;
        const img = G.art.prop('stree|' + it.v, 120, 260, (x, w, h) => G.art.spruce(x, w / 2, h, h * 0.96, 600 + it.v, { col: '#123048', dark: '#0b2034', snow: '#dce8f8' }));
        const h = it.h * sc, w = h * 120 / 260;
        ctx.drawImage(img, p[0] - w / 2, p[1] - h, w, h);
      } else if (it.kind === 'lamp') {
        const p = P(it.x, it.z), top = P(it.x, it.z, 9);
        ctx.fillStyle = '#2a3048'; ctx.fillRect(p[0] - 0.12 * p[2], top[1], 0.24 * p[2], p[1] - top[1]);
        ctx.globalCompositeOperation = 'lighter';
        const r = 3.2 * p[2]; ctx.drawImage(G.art.spr.warm, top[0] - r, top[1] - r, r * 2, r * 2);
        ctx.globalCompositeOperation = 'source-over';
      } else if (it.kind === 'net') {
        for (const side of [-1, 1]) {
          const a = P(side * SL.FENCE, it.z), b = P(side * SL.FENCE, it.z + 6), at = P(side * SL.FENCE, it.z, 1.3), bt = P(side * SL.FENCE, it.z + 6, 1.3);
          ctx.fillStyle = 'rgba(240,90,40,0.55)';
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(bt[0], bt[1]); ctx.lineTo(at[0], at[1]); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#3a2a2a'; ctx.fillRect(a[0] - 0.06 * a[2], at[1], 0.12 * a[2], a[1] - at[1]);
        }
      } else if (it.kind === 'gate') {
        const gt = it.g, col = gt.col ? '#2464d0' : '#d22a3a', hw = SL.GATE_W / 2;
        const fx = this.gateFx.find((q) => q.i === gt.i);
        for (const side of [-1, 1]) {
          const x = gt.x + side * hw;
          const b = P(x, gt.z), tp = P(x, gt.z, 1.9);
          if (b[0] < -100 || b[0] > G.W + 100) continue;
          const w = Math.max(1.5, 0.05 * b[2]);
          // shadow, pole, panel
          ctx.globalAlpha = 0.35; ctx.drawImage(G.art.spr.shadow, b[0] - 0.4 * b[2], b[1] - 0.08 * b[2], 0.8 * b[2], 0.16 * b[2]); ctx.globalAlpha = 1;
          ctx.fillStyle = col; ctx.fillRect(b[0] - w / 2, tp[1], w, b[1] - tp[1]);
          const pw = 0.8 * b[2], ph = 0.55 * b[2], px = side < 0 ? b[0] : b[0] - pw, py = tp[1] + 0.05 * b[2];
          const panel = G.art.prop('panel|' + gt.col + '|' + (side < 0 ? 0 : 1), 64, 44, (x2, w2, h2) => {
            x2.fillStyle = col; x2.fillRect(0, 0, w2, h2);
            x2.fillStyle = 'rgba(255,255,255,0.85)'; x2.fillRect(0, h2 * 0.36, w2, h2 * 0.28);
            x2.fillStyle = col; x2.font = `900 ${h2 * 0.24}px Arial`; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText('FROSTHEIM', w2 / 2, h2 * 0.51);
          });
          ctx.drawImage(panel, px, py, pw, ph);
        }
        if (fx && !fx.ok) {
          const b = P(gt.x, gt.z, 1);
          G.ui.text(ctx, '✕', b[0], b[1], { size: 1.6 * b[2], weight: 900, align: 'center', color: '#ff5a4a', alpha: 1 - fx.t / 0.8 });
        }
        // the gate number on a little marker in the snow
        void s;
      } else if (it.kind === 'finish') {
        const a = P(-SL.FENCE, it.z), b = P(SL.FENCE, it.z), at = P(-SL.FENCE, it.z, 6), bt = P(SL.FENCE, it.z, 6);
        ctx.fillStyle = '#d22a3a'; ctx.fillRect(a[0] - 0.3 * a[2], at[1], 0.6 * a[2], a[1] - at[1]); ctx.fillRect(b[0] - 0.3 * b[2], bt[1], 0.6 * b[2], b[1] - bt[1]);
        const bw = b[0] - a[0], bh = 1.6 * a[2];
        ctx.drawImage(G.art.board('MÅL · FROSTHEIM', 30 * 24, 1.6 * 24, '#d22a3a', '#ffffff'), a[0], at[1], bw, bh);
        ctx.fillStyle = '#d22a3a'; ctx.fillRect(a[0], a[1] - 0.08 * a[2], bw, 0.16 * a[2]);
        G.art.torch(ctx, a[0] - 1.2 * a[2], a[1], 2 * a[2], t, 1); G.art.torch(ctx, b[0] + 1.2 * b[2], b[1], 2 * b[2], t, 2);
      } else if (it.kind === 'crowd') {
        const p = P(it.x, it.z);
        const ref = 22, bw = 10, bh = 2.4;
        const fr = this.cheerT > 0 ? Math.floor(t * 5) % 2 : 0;
        const img = G.art.prop('scrowd|' + (Math.round(it.z) % 3) + '|' + fr, bw * ref, bh * ref, (x, w, h) => G.art.paintCrowd(x, 0, w, h, { seed: 2000 + Math.round(it.z) % 3, rows: 2, stand: false }, fr));
        const w = bw * p[2], h = bh * p[2];
        ctx.drawImage(img, it.side < 0 ? p[0] - w : p[0], p[1] - h, w, h);
        if (Math.round(it.z / 10) % 2) G.art.flag(ctx, 'no', p[0], p[1] - 2.6 * p[2], 2.6 * p[2], 1.2 * p[2], t, it.z);
      } else if (it.kind === 'ghost') {
        const p = P(it.x, it.z);
        const e = G.fig.back({ lean: 0, tuck: 0.5 }, this.ghostLook, p[2] * 1.1);
        ctx.globalAlpha = 0.3; G.fig.draw(ctx, e, p[0], p[1]); ctx.globalAlpha = 1;
      }
    }
    drawSkier(ctx, P) {
      const s = this.sim;
      const p = P(s.x, s.z);
      const lean = G.clamp(s.steer * 0.85 + s.th * 0.25, -1, 1);
      const tuck = s.tuck ? 1 : 0.25;
      const e = G.fig.back({ lean, tuck, plow: s.plow, pole: Math.sin(this.t * 3) * 0.5 }, this.look, p[2] * 1.1);
      ctx.globalAlpha = 0.45; ctx.drawImage(G.art.spr.shadow, p[0] - 0.7 * p[2], p[1] - 0.12 * p[2], 1.4 * p[2], 0.24 * p[2]); ctx.globalAlpha = 1;
      G.fig.draw(ctx, e, p[0], p[1]);
    }
    drawHud(ctx) {
      const u = G.u, W = G.W, H = G.H, s = this.sim, sf = G.safe, UI = G.ui, C = this.course;
      const tt = s.t0 != null ? (s.raw != null ? s.raw : s.t - s.t0) : 0;
      if (!this.o.attract) {
        UI.text(ctx, G.fmtTime(tt), W / 2, sf.t + 30 * u, { size: 32 * u, weight: 900, align: 'center', sd: 2 });
        UI.text(ctx, 'PORT ' + Math.min(C.gates.length, s.next + 1) + ' / ' + C.gates.length + (s.missed ? '   +' + s.missed * SL.PEN + ' s' : ''), W / 2, sf.t + 58 * u, { size: 14 * u, weight: 800, align: 'center', color: s.missed ? '#ffb0a0' : '#dfe6ff' });
        UI.text(ctx, Math.round(s.v * 3.6) + ' km/t', W / 2, sf.t + 78 * u, { size: 13 * u, weight: 700, align: 'center', color: '#c8d4ff', shadow: false });
      }
      if (s.phase === 'ready' && !this.demo) G.banner(ctx, 'KLAR …', H * 0.42, { size: 30, color: '#ffe08a' });
      for (const p of this.pops) {
        const a = p.out != null ? Math.max(0, (p.life - p.t) / 0.18) * 0.7 : Math.min(1, p.t * 6, (p.life - p.t) * 3);
        const up = p.out != null ? (p.t - p.out) * 160 * u : 0;
        UI.text(ctx, p.text, W / 2, H * 0.4 - p.t * 12 * u - up, { size: UI.fitSize(ctx, p.text, p.size * u, W - 30 * u, 900), weight: 900, align: 'center', color: p.col, alpha: a, spacing: 1.5, sd: 2 });
      }
      if (!this.human) return;
      // the two big hold pads
      const R = Math.min(52 * u, W * 0.12), y = H - sf.b - R - 16 * u;
      [['L', sf.l + R + 18 * u, s.L], ['R', W - sf.r - R - 18 * u, s.R]].forEach(([k, x, on]) => {
        const img = G.art.prop('spad|' + k + '|' + (on ? 1 : 0) + '|' + Math.round(R), R * 2 + 4, R * 2 + 4, (c2, w) => {
          c2.globalAlpha = on ? 0.85 : 0.45;
          c2.beginPath(); c2.arc(w / 2, w / 2, R, 0, Math.PI * 2); c2.fillStyle = on ? G.SEATS[this.seat].col : 'rgba(30,50,110,0.6)'; c2.fill();
          c2.globalAlpha = 1; c2.lineWidth = 2; c2.strokeStyle = 'rgba(255,255,255,0.8)'; c2.stroke();
          c2.fillStyle = '#fff'; c2.beginPath();
          const d = k === 'L' ? -1 : 1;
          c2.moveTo(w / 2 + d * R * 0.45, w / 2); c2.lineTo(w / 2 - d * R * 0.2, w / 2 - R * 0.4); c2.lineTo(w / 2 - d * R * 0.2, w / 2 + R * 0.4); c2.closePath(); c2.fill();
        });
        ctx.drawImage(img, x - R - 2, y - R - 2, R * 2 + 4, R * 2 + 4);
      });
      if (s.phase === 'run' && s.t - s.t0 < 4 && G.totals.d.events < 4) UI.text(ctx, 'HOLD VENSTRE / HØYRE · BEGGE = BREMS', W / 2, y + 4 * u, { size: 15 * u, weight: 800, align: 'center', color: '#ffe08a' });
    }
    fingers() {
      const s = this.sim, W = G.W, H = G.H;
      const x = s.L && s.R ? W * 0.5 : s.L ? W * 0.22 : s.R ? W * 0.78 : W * 0.5;
      const label = s.L && s.R ? 'BEGGE = BREMS' : s.L ? 'HOLD VENSTRE' : s.R ? 'HOLD HØYRE' : 'SLIPP = FART';
      return [{ x, y: H * 0.45, down: s.L || s.R, since: null, label }];
    }
  }
  G.SlalomRun = SlalomRun;
})();
