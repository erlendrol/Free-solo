'use strict';
/* SKØYTER view: an outdoor rink at night, seen from the side like a TV camera on a rail. The track is unrolled
   (x = metres raced); curves are shown by the skaters leaning, the boards changing to curve markings, the
   background swinging round and the little oval map. Touch: one player = left half / right half are the feet;
   two players = each their half of the screen (left quarter / right quarter of it). */
(function () {
  const G = window.G;
  const TR = G.SKATE_TRACK;
  const TAU = Math.PI * 2;
  const isCurve = (s) => TR[G.skateSeg(s)].t === 'c';

  class SkateRun {
    constructor(o) {
      this.o = o;
      this.seats = o.seats;
      this.humans = (o.humans || [false, false]).map((h) => !!h && !o.demo);
      this.demo = !!o.demo;
      this.sim = new G.SkateSim({ seed: o.seed || 1 });
      this.bots = this.seats.map((seat, i) => (this.humans[i] ? null : new G.SkateBot(this.sim, i, o.level, (o.seed || 1) * 13 + i, (o.skills || [])[i] || 0)));
      this.nh = this.humans.filter((x) => x).length;
      this.looks = this.seats.map((s) => G.lookOf(s, 'skate', s + 1));
      this.cam = { x: 0, ppm: 90, vx: 0 };
      this.t = 0; this.parts = new G.Particles(240); this.snow = new G.Snowfall(60);
      this.pops = []; this.flash = 0; this.doneT = 0; this.cheerT = 0; this.crowdFrame = 0;
      this.ring = [{ since: 9, foot: -1 }, { since: 9, foot: -1 }];
      this.attractLen = 16;
      this.demoLen = 11;
      if (this.demo && !o.attract) this.demoSkip();
      this.best = o.best || null;
    }
    // the intro demo starts a little before the first curve so the lean is shown quickly
    demoSkip() {
      const s = this.sim;
      let n = 0;
      while (n < 120 * 9 && !(s.phase === 'race' && s.sk[0].s > 62)) { for (const b of this.bots) if (b) b.update(); s.step(1 / 120); n++; }
      this.cam.x = s.sk[0].s;
    }
    get done() { return this.sim.phase === 'over' && this.doneT > 2.2; }
    results() { return this.seats.map((seat, i) => ({ seat, time: this.sim.sk[i].time, split: this.sim.sk[i].split })); }
    // ---------- input ----------
    zoneOf(ptr) {
      const W = G.W;
      if (this.nh === 2) {
        const half = ptr.x < W / 2 ? 0 : 1, loc = (ptr.x - half * W / 2) / (W / 2);
        return { i: this.playerIdx(half), foot: loc < 0.5 ? 0 : 1, half };
      }
      return { i: this.humans.indexOf(true), foot: ptr.x < W / 2 ? 0 : 1, half: -1 };
    }
    playerIdx(half) { const hs = [0, 1].filter((i) => this.humans[i]); return hs[half] != null ? hs[half] : hs[0]; }
    down(ptr) {
      const z = this.zoneOf(ptr);
      if (z.i < 0) return;
      ptr.zone = 'sk' + z.i; ptr.foot = z.foot;
      this.sim.press(z.i, z.foot);
      this.sim.setHeld(z.i, G.input.held('sk' + z.i));
      this.ring[z.i].since = 0; this.ring[z.i].foot = z.foot;
    }
    up(ptr) { if (ptr.zone && ptr.zone.indexOf('sk') === 0) { const i = +ptr.zone.slice(2); this.sim.setHeld(i, G.input.held(ptr.zone) + this.keysHeld(i)); } }
    keySet(i) {
      const K = G.PLAY_KEYS;
      if (this.nh === 2) return this.humans.indexOf(true) === i ? { a: ['KeyA', 'KeyZ', 'GpL'], b: ['KeyD', 'KeyX', 'GpR'] } : { a: ['ArrowLeft', 'KeyJ', 'GpL1'], b: ['ArrowRight', 'KeyL', 'GpR1'] };
      return { a: K.a, b: K.b.concat(K.hold) };
    }
    keysHeld(i) { const k = this.keySet(i); let n = 0; for (const c of k.a.concat(k.b)) if (G.input.keys.has(c)) n++; return n; }
    key(code, down) {
      for (let i = 0; i < 2; i++) {
        if (!this.humans[i]) continue;
        const k = this.keySet(i);
        const foot = k.a.includes(code) ? 0 : k.b.includes(code) ? 1 : -1;
        if (foot < 0) continue;
        if (down) { this.sim.press(i, foot); this.ring[i].since = 0; this.ring[i].foot = foot; }
        this.sim.setHeld(i, this.keysHeld(i) + G.input.held('sk' + i));
      }
    }
    releaseAll() { for (let i = 0; i < 2; i++) this.sim.setHeld(i, 0); }

    // feedback words: a small queue per skater (the newest at that skater's anchor, the one before it moves up and
    // fades out; older ones go) so two quick verdicts never land on top of each other
    pop(text, i, col, size, life) {
      for (const p of this.pops) if (p.i === i) { p.age++; if (p.age >= 2) p.life = 0; else p.life = Math.min(p.life, p.t + 0.6); }
      this.pops.push({ text, i, col: col || '#ffffff', size: size || 24, t: 0, life: life || 1.1, age: 0, lift: 0 });
      if (this.pops.length > 8) this.pops.shift();
    }
    update(dt) {
      this.t += dt;
      const s = this.sim;
      for (const b of this.bots) if (b) b.update();
      s.update(dt);
      if (s.phase === 'over') this.doneT += dt;
      for (const e of s.events) this.onEvent(e);
      s.events.length = 0;
      // camera: between the two skaters, zooming out to keep both in the picture
      const a = s.sk[0], b = s.sk[1];
      const mid = (a.s + b.s) / 2, gap = Math.abs(a.s - b.s);
      const base = G.portrait ? Math.min(G.W / 6.5, G.H / 11) : Math.min(G.W / 13, G.H / 7.2);
      const ppmT = G.clamp((G.W * 0.62) / Math.max(1, gap + 3), base * 0.35, base);
      const c = this.cam, ox = c.x;
      c.x += (mid + 1.2 - c.x) * (1 - Math.exp(-dt * 6));
      c.ppm += (ppmT - c.ppm) * (1 - Math.exp(-dt * 2.5));
      c.vx = dt > 0 ? (c.x - ox) / dt : 0;
      this.parts.update(dt);
      this.snow.update(dt, c.vx * c.ppm * 0.15, 0);
      for (const p of this.pops) { p.t += dt; p.lift += (p.age - p.lift) * Math.min(1, dt * 14); }
      this.pops = this.pops.filter((p) => p.t < p.life);
      for (const r of this.ring) r.since += dt;
      if (this.flash > 0) this.flash -= dt;
      if (this.cheerT > 0) { this.cheerT -= dt; this.crowdFrame = Math.floor(this.t * 5) % 2; } else this.crowdFrame = 0;
      if (!this.demo) {
        const v = Math.max(a.v, b.v);
        G.audio.amb({ ice: G.clamp(v / 15, 0, 1) });
        G.audio.crowd(0.35 + G.clamp(v / 15, 0, 1) * 0.35 + (s.phase === 'race' && Math.abs(a.s - b.s) < 2 && a.s > 350 ? 0.25 : 0));
      }
    }
    onEvent(e) {
      const s = this.sim, A = G.audio, snd = !this.demo;
      const k = e.i != null ? s.sk[e.i] : null;
      const u = k ? G.clamp(0.5 + (k.s - this.cam.x) * this.cam.ppm / G.W, 0.05, 0.95) : 0.5;
      switch (e.type) {
        case 'set': if (snd) A.sfx('tick'); break;
        case 'gun': if (snd) { A.sfx('gun'); A.cheer(0.4, false); } this.flash = 0.25; break;
        case 'false': if (snd) A.sfx('false'); this.pop('TJUVSTART!', e.i, '#ff8a7a', 30, 1.8); if (this.humans[e.i]) G.vibrate([80, 40, 80]); break;
        case 'push':
          if (snd) A.sfx('skate', e.foot ? Math.min(0.95, u + 0.08) : Math.max(0.05, u - 0.08), 0.4 + e.q * 0.6);
          if (this.humans[e.i] && !this.demo) { if (e.perfect) this.pop('PERFEKT', e.i, '#9effa8', 18, 0.6); }
          this.spray(k, 3);
          break;
        case 'cross': if (snd && !e.weak) A.sfx('skate', u, 0.5); this.spray(k, 2); break;
        case 'slip': if (snd) A.sfx('slip', u); if (this.humans[e.i]) { this.pop('FOR FORT!', e.i, '#ffb070', 22); G.vibrate(40); } break;
        case 'wrong': if (this.humans[e.i]) this.pop('ANNEN FOT!', e.i, '#ffb070', 20); break;
        case 'lean': if (this.humans[e.i]) this.pop(e.q > 0.85 ? 'FIN SVING!' : e.d < 0 ? 'TIDLIG' : 'SEN', e.i, e.q > 0.85 ? '#9effa8' : '#ffe08a', 20); break;
        case 'sling': if (this.humans[e.i] && e.q > 0.5) this.pop('+ ' + G.fmtNum(e.dv * 3.6, 1) + ' km/t', e.i, '#9effa8', 20); break;
        case 'early': if (this.humans[e.i]) this.pop('HOLD HELE SVINGEN', e.i, '#ffb070', 18, 1.4); break;
        case 'wide': if (this.humans[e.i]) this.pop('UT AV SVINGEN!', e.i, '#ffb070', 20); break;
        case 'split': if (!this.demo) this.pop('100 m: ' + G.fmtTime(e.t), e.i, '#dfe6ff', 18, 1.6); break;
        case 'finish': {
          const first = s.sk.filter((x) => x.time != null).length === 1;
          if (snd) A.cheer(first ? 0.9 : 0.6, first);
          this.cheerT = first ? 3 : 1.5;
          this.pop(G.fmtTime(e.time), e.i, '#ffe08a', 30, 3);
          if (this.humans[e.i]) G.vibrate(first ? [40, 30, 80] : 30);
          break;
        }
        default: break;
      }
    }
    spray(k, n) {
      if (!k) return;
      this.parts.burst(k.s - 0.4, 0.05, n, { sp: 2.2, vx: -k.v * 0.1, vy: 1.5, life: 0.4, s: 0.18, kind: 'snow', g: -6, lane: k.laneY });
    }

    // ---------- drawing ----------
    render(ctx) {
      const W = G.W, H = G.H, c = this.cam, s = this.sim, t = this.t, u = G.u;
      // how far the view has "turned" through the curves (for the backdrop)
      let turn = 0;
      for (const seg of TR) if (seg.t === 'c') turn += G.clamp((c.x - seg.s0) / seg.len, 0, 1);
      const yb = H * (!G.portrait && H / W < 0.6 ? 0.44 : 0.5);   // the boards' top edge (the far edge of the ice)
      G.backdrop(ctx, { horizon: H * 0.36, camX: c.x * 6 + turn * G.W * 1.3, camY: 0, town: true, seed: 1, forest: false });
      // the stands with the crowd behind the boards (a repeating set of painted chunks)
      const sh = Math.round(H * 0.22), sy = yb - sh - H * 0.035;
      const ST = G.strip('stands', sh, (x, x0, w, h, v) => G.art.paintCrowd(x, x0, w, h, { seed: 500, rows: 3 }, v), 14, 6, 0.85);
      ST.draw(ctx, -c.x * c.ppm * 0.78, sy, () => this.crowdFrame);
      // floodlight masts behind the stands (parallax 0.6)
      for (let i = -1; i < 4; i++) {
        const px = ((i * 420 - c.x * c.ppm * 0.6) % (420 * 4) + 420 * 4) % (420 * 4) - 200;
        ctx.fillStyle = '#20263c'; ctx.fillRect(px - 3, H * 0.06, 6, sy - H * 0.06);
        ctx.fillStyle = '#343c5c'; ctx.fillRect(px - 26, H * 0.05, 52, 12);
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7;
        ctx.drawImage(G.art.spr.warm, px - 70, H * 0.05 - 60, 140, 130); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
      // the ice: from the boards to the bottom
      const g = ctx.createLinearGradient(0, yb, 0, H);
      g.addColorStop(0, '#8fa8d8'); g.addColorStop(0.25, '#c8daf4'); g.addColorStop(1, '#e6f0ff');
      ctx.fillStyle = g; ctx.fillRect(0, yb, W, H - yb);
      // light pools reflected in the ice
      ctx.globalCompositeOperation = 'lighter';
      if (!G.lowFx()) for (let i = 0; i < 4; i++) {
        const px = ((i * 420 - c.x * c.ppm * 0.6) % (420 * 4) + 420 * 4) % (420 * 4) - 200;
        ctx.globalAlpha = 0.28; ctx.drawImage(G.art.spr.pool, px - 100, yb + 4, 200, (H - yb) * 0.8);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      // depth: 0 at the boards, 1 at the bottom. Screen x of world x at depth d
      const D = (d) => 0.72 + 0.5 * d;
      const X = (x, d) => W / 2 + (x - c.x) * c.ppm * D(d);
      const Y = (d) => yb + (H - yb) * d;
      const laneD = (ly) => 0.36 + 0.3 * (1 - ly);    // lane 0 = inner (near), 1 = outer (far)
      // the boards with ads (curve sections get chevrons)
      const bh = H * 0.045, bw = 8;
      const x0 = Math.floor((c.x - W / 2 / (c.ppm * D(0)) - 8) / bw) * bw;
      for (let x = x0; x < c.x + W / 2 / (c.ppm * D(0)) + 8; x += bw) {
        const k = Math.floor(x / bw);
        const curve = isCurve(x + bw / 2);
        const ad = curve ? ['SVING', '#e8b020', '#1a1a20'] : G.art.ADS[((k % 9) + 9) % 9];
        const img = G.art.board(ad[0], 8 * 24, 1.1 * 24, ad[1], ad[2]);
        ctx.drawImage(img, X(x, 0), Y(0) - bh, bw * c.ppm * D(0) + 1, bh);
      }
      ctx.fillStyle = '#f4f8ff'; ctx.fillRect(0, Y(0) - 2, W, 3);
      // lane lines and rubber blocks
      for (const [d, col, h] of [[0.12, 'rgba(255,255,255,0.5)', 2], [laneD(0.5), 'rgba(40,80,200,0.55)', 2], [0.92, 'rgba(200,40,40,0.4)', 3]]) { ctx.fillStyle = col; ctx.fillRect(0, Y(d), W, h); }
      const blk = 4;
      for (let x = Math.floor((c.x - 20) / blk) * blk; x < c.x + 25; x += blk) {
        const curve = isCurve(x);
        for (const d of [0.12, laneD(0.5), 0.92]) {
          const sx = X(x, d), sz = (curve ? 7 : 5) * D(d);
          if (sx < -20 || sx > W + 20) continue;
          ctx.fillStyle = curve ? '#e8b020' : '#2a2a3a'; ctx.fillRect(sx - sz, Y(d) - sz * 0.4, sz * 2, sz * 0.8);
        }
      }
      // start / finish lines and the 100 m mark
      for (const [x, col, label] of [[0, '#d22a3a', 'START'], [100, '#2464d0', '100 M'], [G.SKATE_LEN, '#d22a3a', 'MÅL']]) {
        const a = X(x, 0), b = X(x, 1);
        if (Math.max(a, b) < -30 || Math.min(a, b) > W + 30) continue;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(a - 2, Y(0)); ctx.lineTo(a + 2, Y(0)); ctx.lineTo(b + 4, Y(1)); ctx.lineTo(b - 4, Y(1)); ctx.closePath(); ctx.fill();
        if (label === 'MÅL') {
          const fb = G.art.board('MÅL', 6 * 24, 1.3 * 24, '#d22a3a', '#ffffff');
          ctx.drawImage(fb, a - 3 * c.ppm * 0.72, Y(0) - bh - 1.6 * c.ppm * 0.72, 6 * c.ppm * 0.72, 1.3 * c.ppm * 0.72);
        }
      }
      // the skaters (far lane first), with a reflection in the ice
      const order = [0, 1].sort((i, j) => laneD(s.sk[j].laneY || 0) - laneD(s.sk[i].laneY || 0));
      for (const i of order.reverse()) this.drawSkater(ctx, i, X, Y, laneD);
      this.parts.draw(ctx, (x, y) => [X(x, 0.5), Y(0.5) - y * c.ppm], c.ppm * 0.6);
      this.snow.draw(ctx, 0.6);
      if (this.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${this.flash})`; ctx.fillRect(0, 0, W, H); }
      if (!this.hideHud) this.drawHud(ctx, laneD);
      void t; void u;
    }
    drawSkater(ctx, i, X, Y, laneD) {
      const s = this.sim, k = s.sk[i], c = this.cam;
      const d = laneD(k.laneY == null ? (i % 2 ? 1 : 0) : k.laneY);
      const ppm = c.ppm * (0.72 + 0.5 * d) * 0.95;
      let P, rot = 0;
      if (s.phase === 'ready' || s.phase === 'set') P = G.poses.skateReady(s.phase === 'set' ? 0.3 : 0);
      else {
        const T = G.skateT(k.v), f = G.clamp((s.t - k.lastPush) / T, 0, 1);
        const ph = ((k.stride + f) / 2) % 1;
        const glide = k.time != null || (k.v > 10 && k.lean == null && false);
        P = G.poses.skate(k.time != null ? 0.25 : ph, glide || k.time != null);
        if (k.lean && isCurve(k.s)) rot = -0.06;
        if (k.slipT > 0) rot = 0.12 * Math.sin(k.slipT * 40);
      }
      const e = G.fig.side(P, this.looks[i], ppm);
      const foot = G.figFootY(P, 0.09) * ppm;
      const sx = X(k.s, d), sy = Y(d) - foot;
      // reflection
      ctx.save(); ctx.globalAlpha = 0.18; ctx.translate(sx, Y(d) + foot); ctx.scale(1, -0.55); G.fig.draw(ctx, e, 0, 0, -rot); ctx.restore();
      // shadow
      ctx.globalAlpha = 0.5; ctx.drawImage(G.art.spr.shadow, sx - 1.1 * ppm, Y(d) - 0.12 * ppm, 2.2 * ppm, 0.3 * ppm); ctx.globalAlpha = 1;
      G.fig.draw(ctx, e, sx, sy, rot);
      k.screen = [sx, sy - 1.6 * ppm];
    }
    drawHud(ctx, laneD) {
      const u = G.u, W = G.W, H = G.H, s = this.sim, sf = G.safe, UI = G.ui, c = this.cam;
      // the clock
      const tt = s.phase === 'race' || s.phase === 'over' ? s.t - s.tStart : 0;
      if (!this.o.attract) UI.text(ctx, G.fmtTime(Math.max(0, tt), 2), W / 2, sf.t + 32 * u, { size: 34 * u, weight: 900, align: 'center', color: '#ffffff', sd: 2 });
      // start commands
      if (s.phase === 'ready') G.banner(ctx, 'PÅ PLASS', H * 0.3, { size: 30 });
      if (s.phase === 'set') G.banner(ctx, 'KLAR …', H * 0.3, { size: 30, color: '#ffe08a' });
      if (s.phase === 'race' && s.t - s.tStart < 0.7) G.banner(ctx, 'GO!', H * 0.3, { size: 36, color: '#9effa8' });
      // the oval map
      this.drawMap(ctx, sf.l + 16 * u + 50 * u * 1.3 + 4, sf.t + 16 * u + 50 * u * 0.65 + 4, 50 * u);
      // a small name tag over each skater (pushed apart if they would overlap)
      const tags = [];
      for (let i = 0; i < 2; i++) {
        const k = s.sk[i];
        if (!k.screen) continue;
        const name = this.o.names ? this.o.names[i] : G.SEATS[this.seats[i]].name, fs = 13 * u;
        const tw = UI.measure(ctx, name, fs, 900) + 22 * u, th = fs * 1.7;
        tags.push({ i, name, fs, w: tw, h: th, x: G.clamp(k.screen[0], tw / 2 + 6, W - tw / 2 - 6), y: Math.max(sf.t + 96 * u, k.screen[1] - th - 6 * u) });
      }
      if (tags.length === 2) {
        const [a, b] = tags[0].y < tags[1].y ? [tags[0], tags[1]] : [tags[1], tags[0]];
        if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 4 && b.y - a.y < a.h + 4) a.y = b.y - a.h - 4;
      }
      for (const tg of tags) {
        const S = G.SEATS[this.seats[tg.i]];
        UI.fillRR(ctx, tg.x - tg.w / 2, tg.y, tg.w, tg.h, tg.h / 2, 'rgba(6,10,34,0.62)');
        UI.fillRR(ctx, tg.x - tg.w / 2 + tg.h * 0.22, tg.y + tg.h * 0.22, tg.h * 0.56, tg.h * 0.56, tg.h * 0.28, S.col);
        UI.text(ctx, tg.name, tg.x + tg.h * 0.25, tg.y + tg.h / 2 + 1, { size: tg.fs, weight: 900, align: 'center', color: S.light, shadow: false });
        s.sk[tg.i].tag = tg;
      }
      if (this.best && !this.demo) UI.text(ctx, 'BESTE: ' + G.fmtTime(this.best.time) + ' (' + G.SEATS[this.best.seat].name + ')', W / 2, sf.t + 60 * u, { size: 12 * u, weight: 800, align: 'center', color: '#c8d4ff', shadow: false });
      // the players' own areas: pads, cues, speed and feedback in their half (or the whole width for one player)
      if (!this.demo) {
        const hs = [0, 1].filter((i) => this.humans[i]);
        hs.forEach((i, h) => {
          const x0 = this.nh === 2 ? h * W / 2 : 0, w = this.nh === 2 ? W / 2 : W;
          this.drawPads(ctx, i, x0, w);
        });
      }
      // feedback for a CPU skater (split, finish, false start): over its own name tag
      for (let i = 0; i < 2; i++) {
        if (this.humans[i] && !this.demo) continue;
        const tg = s.sk[i].tag;
        if (tg) this.drawPops(ctx, i, tg.x, tg.y - 16 * u, W);
      }
      if (this.nh === 2 && !this.demo) { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(W / 2 - 1, H * 0.55, 2, H * 0.45); }
      void laneD; void c;
    }
    // one skater's feedback queue at an anchor (bottom of the newest line); the older line sits above, dimmer
    drawPops(ctx, i, x, y, maxW, maxSize) {
      const u = G.u, UI = G.ui;
      for (const p of this.pops) {
        if (p.i !== i) continue;
        const a = Math.min(1, p.t * 10, (p.life - p.t) * 4) * (p.age ? 0.5 : 1);
        const size = Math.min(maxSize || 1e9, UI.fitSize(ctx, p.text, p.size * u * (p.age ? 0.8 : 1), maxW, 900));
        UI.text(ctx, p.text, x, y - p.lift * (maxSize || 26 * u) * 1.15, { size, weight: 900, align: 'center', color: p.col, alpha: a, sd: 2 });
      }
    }
    drawPads(ctx, i, x0, w) {
      const u = G.u, H = G.H, s = this.sim, k = s.sk[i], sf = G.safe, UI = G.ui, S = G.SEATS[this.seats[i]];
      const want = s.phase === 'race' && k.time == null ? s.want(i) : null;
      const R = Math.min(46 * u, w * 0.11, H * 0.075), y = H - sf.b - R - 14 * u;
      const pads = [x0 + Math.max(R + 14 * u, w * 0.16), x0 + w - Math.max(R + 14 * u, w * 0.16)];
      const held = G.input.held('sk' + i) + this.keysHeld(i) > 0;
      pads.forEach((px, foot) => {
        const next = want && want.act === 'foot' && (want.foot === foot || want.foot === -1);
        const img = G.art.prop('pad|' + this.seats[i] + '|' + foot + '|' + Math.round(R) + '|' + (next ? 1 : 0), R * 2 + 4, R * 2 + 4, (x, ww) => {
          const cx = ww / 2;
          const gg = x.createRadialGradient(cx, cx * 0.8, R * 0.1, cx, cx, R);
          gg.addColorStop(0, next ? S.light : 'rgba(255,255,255,0.35)'); gg.addColorStop(1, next ? S.col : 'rgba(40,60,120,0.45)');
          x.globalAlpha = next ? 0.85 : 0.55;
          x.beginPath(); x.arc(cx, cx, R, 0, TAU); x.fillStyle = gg; x.fill();
          x.globalAlpha = 1; x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,0.8)'; x.stroke();
          x.fillStyle = '#ffffff'; x.font = `900 ${R * 0.62}px system-ui, Roboto, Arial`; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.fillText(foot ? 'H' : 'V', cx, cx + 2);
        });
        ctx.drawImage(img, px - R - 2, y - R - 2, R * 2 + 4, R * 2 + 4);
        // the rhythm ring: closes in on the pad when it is time
        if (next && want.T) {
          const p = G.clamp(want.phase, 0, 1.4);
          const rr = R * (1 + Math.max(0, 1 - p) * 1.1);
          const ok = Math.abs(p - 1) < 0.15;
          const ring = G.art.prop('ring|' + (ok ? 1 : 0) + '|' + Math.round(R), R * 2.4, R * 2.4, (x, ww) => { x.lineWidth = Math.max(3, R * 0.1); x.strokeStyle = ok ? '#7dffa0' : '#ffffff'; x.beginPath(); x.arc(ww / 2, ww / 2, R * 1.1, 0, TAU); x.stroke(); });
          const sc = rr / (R * 1.1);
          ctx.globalAlpha = p > 1.15 ? 0.4 : 0.9;
          ctx.drawImage(ring, px - R * 1.2 * sc, y - R * 1.2 * sc, R * 2.4 * sc, R * 2.4 * sc);
          ctx.globalAlpha = 1;
        }
      });
      // narrow halves (two players on a phone): name/speed, feedback and cue stack above the pads instead of between
      const midW = pads[1] - pads[0] - 2 * R - 10 * u, mx = x0 + w / 2, narrow = midW < 120 * u;
      // the cue line above the pads: curve hold/release, or the rhythm reminder when the auto shuffle is on
      const cueY = narrow ? y - R - 70 * u : y - R - 18 * u;
      if (want && (want.act === 'lean' || want.act === 'hold' || want.act === 'release')) {
        const txt = want.act === 'lean' ? (want.tIn > 0.6 ? 'SVING – GJØR DEG KLAR' : 'HOLD NÅ!') : want.act === 'hold' ? 'HOLD …' : 'SLIPP!';
        const col = want.act === 'release' ? '#9effa8' : want.act === 'lean' && want.tIn <= 0.6 ? '#ffe08a' : '#dfe6ff';
        const a = want.act === 'hold' ? 0.8 : 0.7 + 0.3 * Math.sin(this.t * 14);
        UI.text(ctx, txt, x0 + w / 2, cueY, { size: UI.fitSize(ctx, txt, 22 * u, w - 20 * u, 900), weight: 900, align: 'center', color: col, alpha: a, sd: 2 });
        if (held && want.act !== 'lean') { ctx.globalAlpha = 0.35; ctx.drawImage(G.art.spr.gold, x0 + w / 2 - 60 * u, y - 60 * u, 120 * u, 120 * u); ctx.globalAlpha = 1; }
      } else if (k.auto && s.phase === 'race') {
        UI.text(ctx, 'TRYKK V – H – V – H', x0 + w / 2, cueY, { size: UI.fitSize(ctx, 'TRYKK V – H – V – H', 18 * u, w - 20 * u, 900), weight: 900, align: 'center', color: '#ffe08a', alpha: 0.7 + 0.3 * Math.sin(this.t * 8) });
      }
      // between the pads (or stacked above them when narrow): this player's feedback, newest at the bottom with the
      // one before above it, and name + speed under it
      const name = this.o.names ? this.o.names[i] : S.name;
      const sp = name + ' · ' + (k.time != null ? G.fmtTime(k.time) : Math.round(k.v * 3.6) + ' km/t');
      if (!narrow) {
        UI.text(ctx, sp, mx, y + R * 0.62, { size: UI.fitSize(ctx, sp, 14 * u, midW, 900), weight: 900, align: 'center', color: S.light });
        this.drawPops(ctx, i, mx, y - R * 0.05, midW, Math.min(24 * u, R * 0.62));
      } else {
        UI.text(ctx, sp, mx, y - R - 12 * u, { size: UI.fitSize(ctx, sp, 13 * u, w - 12 * u, 900), weight: 900, align: 'center', color: S.light });
        this.drawPops(ctx, i, mx, y - R - 36 * u, w - 12 * u, 17 * u);
      }
    }
    drawMap(ctx, cx, cy, R) {
      const img = G.art.prop('oval|' + Math.round(R), R * 2.6 + 8, R * 1.3 + 8, (x, w, h) => {
        x.fillStyle = 'rgba(6,10,34,0.55)';
        G.ui.rr(x, 0, 0, w, h, h / 2); x.fill();
        x.strokeStyle = '#dfe8ff'; x.lineWidth = 3; G.ui.rr(x, 8, 8, w - 16, h - 16, (h - 16) / 2); x.stroke();
        x.strokeStyle = 'rgba(80,120,220,0.8)'; x.lineWidth = 1.5; G.ui.rr(x, 13, 13, w - 26, h - 26, (h - 26) / 2); x.stroke();
      });
      const w = R * 2.6 + 8, h = R * 1.3 + 8;
      ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
      // position on the oval: straights along the bottom/top, curves on the ends (counter-clockwise)
      const pos = (s) => {
        const r = (h - 16) / 2 - 2, L = w - 16 - 2 * r - 4;
        const seg = G.skateSeg(Math.min(s, 499.9)), S = TR[seg], f = (s - S.s0) / S.len;
        const left = cx - L / 2, right = cx + L / 2;
        if (seg === 0) return [left + L * (0.35 + 0.65 * f), cy + r];
        if (seg === 1) { const a = Math.PI / 2 - f * Math.PI; return [right + Math.cos(a) * r, cy + Math.sin(a) * r]; }
        if (seg === 2) return [right - L * f, cy - r];
        if (seg === 3) { const a = -Math.PI / 2 - f * Math.PI; return [left + Math.cos(a) * r, cy + Math.sin(a) * r]; }
        return [left + L * Math.min(1, f) * 0.35 + 0, cy + r];
      };
      const pts = [0, 1].map((i) => { const k = this.sim.sk[i]; const [px, py] = pos(k.s); return { i, px, py, ln: k.laneY == null ? i : k.laneY }; });
      // the two lanes: inner skater a little inside the line, outer a little outside; if still on top of each other,
      // spread them apart along the line so both colours show
      for (const p of pts) { const dx = p.px - cx, dy = p.py - cy, d = Math.hypot(dx * 0.5, dy) || 1; const o = (p.ln - 0.5) * 7; p.px += (dx * 0.5 / d) * o * 2; p.py += (dy / d) * o; }
      if (Math.hypot(pts[0].px - pts[1].px, pts[0].py - pts[1].py) < 12) { pts[0].px -= 6; pts[1].px += 6; }
      const D = Math.max(12, R * 0.26);
      for (const p of pts) {
        G.ui.fillRR(ctx, p.px - D / 2 - 2, p.py - D / 2 - 2, D + 4, D + 4, D / 2 + 2, '#ffffff');
        G.ui.fillRR(ctx, p.px - D / 2, p.py - D / 2, D, D, D / 2, G.SEATS[this.seats[p.i]].col);
      }
    }
    fingers() {
      const s = this.sim, k = s.sk[0], W = G.W, H = G.H;
      const w = s.want(0);
      const down = k.lean != null || (s.t - k.lastPush < 0.12 && k.stride > 0);
      const x = w.act === 'foot' ? (k.lastFoot === 0 ? W * 0.25 : W * 0.75) : W * 0.25;
      const label = s.phase !== 'race' ? '' : k.lean ? (w.act === 'release' ? 'SLIPP' : 'HOLD') : w.act === 'lean' ? 'SVING: HOLD' : 'V – H – V – H';
      return [{ x, y: H * 0.42, down, since: s.t - k.lastPush, label }];
    }
  }
  G.SkateRun = SkateRun;
})();
