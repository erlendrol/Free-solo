'use strict';
/* World: the rider on the course. Ground/air/grind physics with a fixed small step, one-button input
   (press = jump from the ground, hold in the air = rotate backwards), landing judgement, tricks and combos,
   pickups, chimney deliveries, the occasional snow slide from behind, run statistics and events.
   Pure logic (no DOM) so it runs headless in node for tests and the bot. */
(function () {
  const G = (window.G = window.G || {});
  const P = G.PHYS;
  const TAU = Math.PI * 2;
  const STEP = 1 / 240;
  const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  G.wrapAngle = wrap;

  const LAND = { perfect: 0.25, good: 0.6, crash: 1.05 };
  G.LAND = LAND;
  const FLIP_SLACK = 0.9;          // a rotation this close to a full turn still counts as a flip
  const flipsOf = (rot) => (rot >= TAU - FLIP_SLACK ? Math.floor((rot + FLIP_SLACK) / TAU) : 0);
  G.flipsOf = flipsOf;
  const FLIP_POINTS = (n) => 250 * (n * (n + 1)) / 2;   // 250, 750, 1500, 2500 ...

  function railY(rail, x) {
    const p = rail.pts;
    if (x <= p[0][0]) return p[0][1];
    for (let i = 1; i < p.length; i++) {
      if (x <= p[i][0]) { const t = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t; }
    }
    return p[p.length - 1][1];
  }
  function railM(rail, x) {
    const p = rail.pts;
    for (let i = 1; i < p.length; i++) if (x <= p[i][0] || i === p.length - 1) return (p[i][1] - p[i - 1][1]) / (p[i][0] - p[i - 1][0]);
    return 0;
  }
  G.railY = railY; G.railM = railM;

  function newStats() {
    return { dist: 0, score: 0, flips: 0, maxFlips: 0, grind: 0, maxGrind: 0, delivered: 0, stars: 0, presents: 0, bounces: 0,
      perfects: 0, maxCombo: 0, maxAir: 0, rocks: 0, avalanches: 0, flipDeliver: 0, zone: 0, time: 0, jumps: 0, ice: 0 };
  }

  class World {
    constructor(seed, opts) {
      opts = opts || {};
      this.seed = seed >>> 0;
      this.t = new G.Terrain(this.seed, opts);
      this.t.ensure(220);
      const y0 = this.t.h(0);
      this.r = {
        x: 0, y: y0, vx: 0, vy: 0, s: opts.speed || 10.5, ang: Math.atan(this.t.slope(0)), spin: 0, rot: 0,
        mode: 'ground', airT: 0, coyote: 9, jumped: false, grind: null, groundT: 0, crouch: 0, boost: 0, maxRot: 0,
        land: null, wobble: 0, ridge: false, iceT: 0,
      };
      this.hold = false;
      this.holdT = 0;
      this.events = [];
      this.stats = newStats();
      this.score = 0;
      this.combo = 0;
      this.comboPts = 0;
      this.comboT = 0;
      this.carry = 0;
      this.time = 0;
      this.over = false;
      this.crash = null;
      this.starChain = 0; this.starT = 9;
      this.zoneIdx = 0;
      this.safe = { x: 0, s: this.r.s };
      this.arng = G.RNG(this.seed ^ 0xA7A1A7);
      this.nextAvX = opts.noAvalanche ? Infinity : 1500 + this.arng() * 700;
      this.av = null;
      this.avgV = 14;
      this.maxX = 0;
      this.hopIds = {};
      this.pileCool = 0;
      this.trail = [];
    }

    emit(type, o) { const e = Object.assign({ type, x: this.r.x, y: this.r.y }, o || {}); this.events.push(e); if (this.events.length > 200) this.events.shift(); return e; }
    mult() { return Math.max(1, this.combo); }
    addPts(base, comboIt) { const p = Math.round(base * (comboIt ? this.mult() : 1)); this.score += p; if (comboIt) this.comboPts += p; return p; }
    trick(n) { this.combo += n || 1; this.comboT = 0; if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo; }
    endCombo() {
      if (this.combo >= 2) this.emit('comboEnd', { n: this.combo, pts: this.comboPts });
      this.combo = 0; this.comboPts = 0; this.comboT = 0;
    }

    // ---------- input ----------
    press() {
      this.hold = true;
      this.holdT = 0;
      const r = this.r;
      if (this.over || r.mode === 'crash') return;
      if (r.mode === 'ground' || r.mode === 'grind' || (r.mode === 'air' && !r.jumped && r.coyote < 0.12)) this.jump();
    }
    release() { this.hold = false; }

    jump() {
      const r = this.r;
      let vx, vy;
      if (r.mode === 'ground') { const m = this.t.slope(r.x), c = 1 / Math.sqrt(1 + m * m); vx = r.s * c; vy = r.s * m * c; }
      else if (r.mode === 'grind') { const m = railM(r.grind.rail, r.x), c = 1 / Math.sqrt(1 + m * m); vx = r.s * c; vy = r.s * m * c; this.endGrind(); }
      else { vx = r.vx; vy = r.vy; }
      if (r.ridge) this.endRidge();
      r.vx = vx; r.vy = Math.min(vy, vy * 0.5) - P.jump;
      if (r.mode !== 'air') { r.rot = 0; r.airT = 0; r.maxRot = 0; }
      r.mode = 'air'; r.jumped = true; r.coyote = 9;
      this.stats.jumps++;
      this.emit('jump');
    }

    // ---------- main update ----------
    update(dt) {
      if (this.over) return;
      const n = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / n;
      for (let i = 0; i < n && !this.over; i++) this.step(h);
    }

    step(dt) {
      const r = this.r, T = this.t;
      this.time += dt;
      this.stats.time = this.time;
      T.ensure(r.x + 160);
      if (r.mode === 'crash') { this.stepCrash(dt); return; }
      const px = r.x, py = r.y;
      if (r.mode === 'ground') this.stepGround(dt);
      else if (r.mode === 'grind') this.stepGrind(dt);
      else this.stepAir(dt, px, py);
      if (r.mode === 'crash') return;
      this.checkObjects(px, py);
      if (r.mode === 'crash') return;
      // combo times out after a moment of plain riding
      if (r.mode === 'ground' && !r.ridge) { this.comboT += dt; if (this.combo > 0 && this.comboT > 1.15) this.endCombo(); }
      else this.comboT = 0;
      if (r.boost > 0) r.boost -= dt;
      // distance + score
      if (r.x > this.maxX) { const d = Math.floor(r.x) - Math.floor(this.maxX); if (d > 0) this.score += d; this.maxX = r.x; this.stats.dist = r.x; }
      const z = G.zoneAt(r.x);
      if (z.idx !== this.zoneIdx) { this.zoneIdx = z.idx; this.stats.zone = Math.max(this.stats.zone, z.idx); this.emit('zone', { name: z.name, id: z.id, idx: z.idx }); }
      this.stats.score = this.score;
      this.avgV += (Math.max(r.vx, 0) - this.avgV) * Math.min(1, dt / 4);
      this.updateAvalanche(dt);
      if (this.starT < 9) this.starT += dt;
      if (this.pileCool > 0) this.pileCool -= dt;
      // safe spot for "continue": solid snow, nothing nasty just ahead
      if (r.mode === 'ground' && T.surf(r.x) === 'snow' && (Math.floor(this.time * 4) !== this._safeTick)) {
        this._safeTick = Math.floor(this.time * 4);
        if (this.isSafeX(r.x)) this.safe = { x: r.x, s: r.s };
      }
      if (Math.floor(this.time * 240) % 3 === 0 && r.x > px) T.prune(r.x);
    }

    isSafeX(x) {
      const T = this.t;
      for (const k of T.rocks) if (k.x1 > x - 3 && k.x0 < x + 22) return false;
      for (const g of T.gaps) if (g.x1 > x - 2 && g.x0 < x + 30) return false;
      for (const c of T.cliffs) if (c.x > x - 2 && c.x < x + 18) return false;
      for (const h of T.houses) if (h.x1 > x - 4 && h.x0 < x + 16) return false;
      for (const p of T.piles) if (Math.abs(p.x - x) < 6) return false;
      const p = T.pieceAt(x);
      return !!p && p.kind === 'curve' && p.surf === 'snow';
    }

    stepGround(dt) {
      const r = this.r, T = this.t;
      const p = T.pieceAt(r.x);
      if (!p || p.kind === 'gap') { this.toAir(); return; }
      const m = G.pieceM(p, r.x), c = 1 / Math.sqrt(1 + m * m), sn = m * c;
      const surf = p.surf;
      const mu = surf === 'ice' ? P.muIce : surf === 'ridge' ? P.muRidge : P.mu;
      let a = P.g * sn - mu * P.g * c - P.drag * r.s * r.s;
      r.s += a * dt;
      if (r.s > P.vmax) r.s -= (r.s - P.vmax) * Math.min(1, 1.6 * dt);
      if (r.s < P.vmin) r.s = P.vmin;
      const nx = r.x + r.s * c * dt;
      if (surf === 'ridge') { if (!r.ridge) this.startRidge(); this.stats.grind += r.s * dt; r.ridgeLen += r.s * dt; }
      else if (r.ridge) this.endRidge();
      if (surf === 'ice') this.stats.ice += r.s * dt;
      if (nx >= p.x1) {
        // crossing into the next piece: lips, drops and gaps launch the sled
        const i = T.pieces.indexOf(p), q = T.pieces[i + 1];
        const mEnd = p.m1, cE = 1 / Math.sqrt(1 + mEnd * mEnd);
        if (!q || q.kind === 'gap' || q.y0 > p.y1 + 0.02 || q.m0 > mEnd + 0.03) {
          r.x = p.x1; r.y = p.y1; r.vx = r.s * cE; r.vy = r.s * mEnd * cE;
          this.toAir();
          return;
        }
        if (q.m0 < mEnd - 0.03) { const d = Math.atan(mEnd) - Math.atan(q.m0); r.s = Math.max(P.vmin, r.s * Math.cos(d)); }
        r.x = nx; r.y = T.h(nx);
      } else {
        // convex curve too tight for this speed: leave the ground
        const k = G.pieceM2(p, r.x) * c * c * c;
        if (k > 0 && r.s * r.s * k > P.g * c * 1.02) {
          r.vx = r.s * c; r.vy = r.s * sn;
          this.toAir();
          return;
        }
        r.x = nx; r.y = G.pieceY(p, nx);
      }
      const m2 = T.slope(r.x);
      r.vx = r.s / Math.sqrt(1 + m2 * m2); r.vy = r.vx * m2;
      // the rider settles onto the slope (with a little wobble after rough landings)
      const tgt = Math.atan(m2);
      r.ang += wrap(tgt - r.ang) * Math.min(1, 14 * dt);
      r.groundT += dt;
      r.crouch += ((this.hold ? 1 : 0) - r.crouch) * Math.min(1, 12 * dt);
      if (r.wobble > 0) r.wobble = Math.max(0, r.wobble - dt * 1.6);
      // fences can be mounted straight from the snow
      for (const rail of T.rails) {
        if (rail.mount && r.x >= rail.x0 && r.x <= rail.x0 + 0.7 && Math.abs(railY(rail, r.x) - r.y) < 0.3) { this.startGrind(rail, true); return; }
      }
      // snow piles throw the sled up
      for (const pl of T.piles) {
        if (r.x >= pl.x - pl.w * 0.75 && r.x <= pl.x + pl.w * 0.4 && this.pileCool <= 0) { this.bounce(pl); return; }
      }
    }

    toAir() {
      const r = this.r;
      if (r.ridge) this.endRidge();
      r.mode = 'air'; r.coyote = 0; r.jumped = false; r.rot = 0; r.airT = 0; r.maxRot = 0; r.spin = 0;
      this.emit('takeoff');
    }

    stepAir(dt, px, py) {
      const r = this.r, T = this.t;
      r.airT += dt;
      r.coyote += dt;
      // rotation: hold to spin backwards, release to stop
      if (this.hold) this.holdT += dt;
      if (this.hold && this.holdT > 0.09) r.spin = Math.min(P.spinMax, r.spin + 75 * dt);
      else r.spin = Math.max(0, r.spin - 90 * dt);
      r.ang -= r.spin * dt;
      r.rot += r.spin * dt;
      if (r.rot > r.maxRot) r.maxRot = r.rot;
      // gentle help: when not spinning, the rider eases towards the slope below
      if (!this.hold && r.spin === 0) {
        const ahead = r.x + Math.max(0, r.vx) * 0.25;
        let tm = T.slope(ahead);
        const pc = T.pieceAt(ahead);
        if (pc && pc.kind === 'gap') tm = pc.m1;
        const d = wrap(r.ang - Math.atan(tm));
        if (Math.abs(d) < 1.5) r.ang -= Math.sign(d) * Math.min(Math.abs(d), 3.2 * dt);
      }
      r.crouch += ((r.spin > 1 ? 1 : 0.2) - r.crouch) * Math.min(1, 10 * dt);
      const sp = Math.hypot(r.vx, r.vy);
      r.vx -= P.drag * sp * r.vx * dt;
      r.vy += (P.g - P.drag * sp * r.vy) * dt;
      if (r.vx < 3) r.vx = 3;
      r.x += r.vx * dt; r.y += r.vy * dt;
      if (r.airT > this.stats.maxAir) this.stats.maxAir = r.airT;
      // rails: catch them from above
      for (const rail of T.rails) {
        if (r.x < rail.x0 || r.x > rail.x1 || r.vy < -0.5) continue;
        const ry = railY(rail, r.x), pry = px >= rail.x0 ? railY(rail, px) : ry;
        if (py <= pry + 0.04 && r.y >= ry - 0.001) { r.y = ry; this.landOnRail(rail); return; }
      }
      const p = T.pieceAt(r.x);
      if (!p) return;
      if (p.kind === 'gap') {
        if (r.y > Math.max(p.y0, p.y1) + 9) this.doCrash('ravine');
        return;
      }
      // the far edge of a gap: a sled just short of it scrambles up, deeper is a crash
      const pp = T.pieceAt(px);
      if (pp && pp.kind === 'gap' && pp !== p && r.y > p.y0 + 0.02) {
        if (r.y - p.y0 < 0.9) { r.y = p.y0; r.x = p.x0 + 0.05; r.ang = Math.atan(p.m0) + Math.sign(wrap(r.ang - Math.atan(p.m0))) * 0.7; this.land(true); return; }
        this.doCrash('wall');
        return;
      }
      const gy = G.pieceY(p, r.x);
      // snow piles are soft trampolines
      for (const pl of T.piles) {
        if (Math.abs(r.x - pl.x) < pl.w && r.y >= pl.y - pl.h * 0.8 && this.pileCool <= 0) { this.bounce(pl, true); return; }
      }
      if (r.y >= gy) { r.y = gy; this.land(false); }
    }

    land(ledge) {
      const r = this.r, T = this.t;
      const m = T.slope(r.x), tg = Math.atan(m);
      const diff = wrap(r.ang - tg), ad = Math.abs(diff);
      if (ad > LAND.crash) { this.doCrash('landing'); return; }
      const flips = flipsOf(r.rot);
      const c = 1 / Math.sqrt(1 + m * m);
      let s = r.vx * c + r.vy * m * c;
      // a short hop over a bump just touches down again
      if (!ledge && flips === 0 && r.airT < 0.4 && ad < LAND.good) {
        r.s = G.clamp(s, P.vmin, P.boostMax);
        r.mode = 'ground'; r.groundT = 0; r.spin = 0; r.rot = 0;
        r.ang = tg + diff * 0.5;
        this.emit('touch', { air: r.airT, impact: Math.max(0, r.vy * c - r.vx * m * c) });
        return;
      }
      const q = ledge ? 'sketchy' : ad < LAND.perfect ? 'perfect' : ad < LAND.good ? 'good' : 'sketchy';
      if (q === 'sketchy') { s *= 0.8; r.wobble = 1; }
      else if (q === 'good') s *= 0.985;
      else { s += 1.2; this.stats.perfects++; }
      let pts = 0;
      if (flips > 0) {
        this.trick(flips);
        s += 1.4 * flips;
        r.boost = 1.2 + flips * 0.4;
        this.stats.flips += flips;
        if (flips > this.stats.maxFlips) this.stats.maxFlips = flips;
        pts = this.addPts(FLIP_POINTS(flips), true);
      }
      if (q === 'perfect') { pts += this.addPts(50, this.combo > 0); if (flips === 0 && r.airT > 0.5) r.boost = Math.max(r.boost, 0.5); }
      if (r.airT > 1.6) pts += this.addPts(Math.round(r.airT * 40), false);
      r.s = G.clamp(s, P.vmin, P.boostMax);
      r.mode = 'ground'; r.groundT = 0; r.spin = 0;
      r.ang = tg + diff * 0.5;
      this.emit('land', { q, flips, air: r.airT, diff, pts, combo: this.combo, impact: Math.max(0, r.vy * c - r.vx * m * c) });
      if (q === 'sketchy') this.endCombo();
      r.rot = 0;
    }

    bounce(pl, fromAir) {
      const r = this.r;
      if (fromAir) {
        const ad = Math.abs(wrap(r.ang - Math.atan(this.t.slope(r.x))));
        const flips = flipsOf(r.rot);
        if (ad > LAND.crash) { this.emit('bail'); this.endCombo(); r.ang = Math.atan(this.t.slope(r.x)); }
        else if (flips > 0) {
          this.trick(flips);
          this.stats.flips += flips;
          if (flips > this.stats.maxFlips) this.stats.maxFlips = flips;
          const pts = this.addPts(FLIP_POINTS(flips), true);
          this.emit('land', { q: ad < LAND.perfect ? 'perfect' : 'good', flips, air: r.airT, diff: 0, pts, combo: this.combo, soft: true });
        }
      } else {
        const m = this.t.slope(r.x), c = 1 / Math.sqrt(1 + m * m);
        r.vx = r.s * c;
      }
      if (r.ridge) this.endRidge();
      r.vx = Math.max(r.vx, P.vmin * 0.9);
      r.vy = -10.5;
      r.mode = 'air'; r.jumped = true; r.coyote = 9; r.rot = 0; r.airT = 0; r.maxRot = 0; r.spin = Math.min(r.spin, 2);
      this.pileCool = 0.35;
      this.trick(1);
      this.stats.bounces++;
      const pts = this.addPts(50, true);
      this.emit('bounce', { pts, combo: this.combo, px: pl.x });
    }

    landOnRail(rail) {
      const r = this.r;
      const m = railM(rail, r.x), tg = Math.atan(m);
      const diff = wrap(r.ang - tg);
      if (Math.abs(diff) > LAND.crash) { this.doCrash('rail'); return; }
      const flips = flipsOf(r.rot);
      if (flips > 0) {
        this.trick(flips);
        this.stats.flips += flips;
        if (flips > this.stats.maxFlips) this.stats.maxFlips = flips;
        const pts = this.addPts(FLIP_POINTS(flips), true);
        this.emit('land', { q: Math.abs(diff) < LAND.perfect ? 'perfect' : 'good', flips, air: r.airT, diff, pts, combo: this.combo, rail: true });
      }
      const c = 1 / Math.sqrt(1 + m * m);
      r.s = G.clamp(r.vx * c + r.vy * m * c, P.vmin, P.boostMax);
      this.startGrind(rail, false);
    }
    startGrind(rail, mounted) {
      const r = this.r;
      if (r.ridge) this.endRidge();
      r.mode = 'grind'; r.grind = { rail, dist: 0 }; r.spin = 0; r.rot = 0;
      r.y = railY(rail, r.x);
      this.comboT = 0;
      this.emit('grindStart', { kind: rail.kind, mounted });
    }
    stepGrind(dt) {
      const r = this.r, g = r.grind, rail = g.rail;
      const m = railM(rail, r.x), c = 1 / Math.sqrt(1 + m * m), sn = m * c;
      r.s += (P.g * sn - P.muRidge * P.g * c - P.drag * r.s * r.s) * dt;
      r.s = G.clamp(r.s, P.vmin, P.boostMax);
      const d = r.s * dt;
      r.x += d * c;
      g.dist += d;
      this.stats.grind += d;
      r.ang += wrap(Math.atan(m) - r.ang) * Math.min(1, 16 * dt);
      r.crouch += ((this.hold ? 1 : 0.5) - r.crouch) * Math.min(1, 10 * dt);
      if (r.x >= rail.x1) {
        r.x = rail.x1; r.y = railY(rail, rail.x1);
        r.vx = r.s * c; r.vy = r.s * sn;
        this.endGrind();
        this.toAir();
        return;
      }
      r.y = railY(rail, r.x);
      r.vx = r.s * c; r.vy = r.s * sn;
    }
    endGrind() {
      const r = this.r, g = r.grind;
      if (!g) return;
      r.grind = null;
      if (g.dist > this.stats.maxGrind) this.stats.maxGrind = g.dist;
      if (g.dist > 1.5) {
        this.trick(1);
        const pts = this.addPts(20 * g.dist, true);
        this.emit('grindEnd', { len: g.dist, pts, combo: this.combo });
      }
      r.mode = 'air';
    }
    startRidge() { const r = this.r; r.ridge = true; r.ridgeLen = 0; this.emit('grindStart', { kind: 'ridge' }); }
    endRidge() {
      const r = this.r;
      r.ridge = false;
      if (r.ridgeLen > this.stats.maxGrind) this.stats.maxGrind = r.ridgeLen;
      if (r.ridgeLen > 1.5) { this.trick(1); const pts = this.addPts(20 * r.ridgeLen, true); this.emit('grindEnd', { len: r.ridgeLen, pts, combo: this.combo, kind: 'ridge' }); }
      r.ridgeLen = 0;
    }

    checkObjects(px, py) {
      const r = this.r, T = this.t;
      const cy = r.y - 0.6;
      for (const it of T.items) {
        if (it.taken || Math.abs(it.x - r.x) > 1.6) continue;
        const dx = it.x - r.x, dy = it.y - cy;
        if (dx * dx + dy * dy < 1.1 * 1.1) {
          it.taken = true;
          if (it.kind === 'star') {
            this.starChain = this.starT < 1.2 ? this.starChain + 1 : 0; this.starT = 0;
            this.stats.stars++;
            this.addPts(10, false);
            this.emit('star', { id: it.id, ix: it.x, iy: it.y, chain: this.starChain });
          } else {
            this.carry++;
            this.stats.presents++;
            this.addPts(50, false);
            this.emit('present', { id: it.id, ix: it.x, iy: it.y, carry: this.carry, c: it.c });
          }
        }
      }
      for (const ch of T.chimneys) {
        if (ch.done || px >= ch.x || r.x < ch.x) continue;
        ch.done = true;
        if (r.y > ch.top + 0.45 || r.y < ch.top - 3.6) continue;
        if (this.carry <= 0) { this.emit('chimneyEmpty', { cx: ch.x, cy: ch.top }); continue; }
        this.carry--;
        this.stats.delivered++;
        const flipping = r.mode === 'air' && (r.spin > 1 || r.rot > 1.5);
        if (flipping) this.stats.flipDeliver++;
        this.trick(1);
        const pts = this.addPts(flipping ? 600 : 400, true);
        this.emit('deliver', { cx: ch.x, cy: ch.top, pts, combo: this.combo, flipping, carry: this.carry });
      }
      for (const k of T.rocks) {
        if (k.x1 < r.x - 1 || k.x0 > r.x + 1) continue;
        if (r.x + 0.55 > k.x0 + 0.12 && r.x - 0.55 < k.x1 - 0.12 && r.y > k.top + 0.12) { this.doCrash(k.kind); return; }
        if (!this.hopIds[k.id] && r.x > k.x1 && px <= k.x1 && r.mode === 'air') {
          this.hopIds[k.id] = 1;
          this.stats.rocks++;
          const pts = this.addPts(30, false);
          this.emit('hop', { pts, kind: k.kind });
        }
      }
    }

    updateAvalanche(dt) {
      const r = this.r;
      if (!this.av) {
        if (r.x >= this.nextAvX && r.mode !== 'crash') {
          const D = G.difficulty(r.x);
          this.av = { x: r.x - 70, v: Math.max(14, this.avgV + 3), t: 0, done: false, D };
          this.emit('avalanche', { phase: 'start' });
        }
        return;
      }
      const a = this.av;
      a.t += dt;
      // it closes in quickly, then keeps pace with a rider who keeps flowing; slow riding gets caught
      if (a.t < 22) {
        const want = a.t < 7 ? this.avgV + 3.5 : G.clamp(this.avgV - 1.2 + a.D * 0.8, 12.5, 24);
        a.v += (want - a.v) * Math.min(1, dt * 1.5);
      } else a.v *= Math.max(0, 1 - dt * 0.7);
      a.x += a.v * dt;
      if (!a.done && a.x >= r.x - 0.4) { this.doCrash('avalanche'); return; }
      if (a.t > 28 && !a.done) {
        a.done = true;
        this.stats.avalanches++;
        const pts = this.addPts(500, false);
        this.emit('avalanche', { phase: 'outrun', pts });
        this.nextAvX = r.x + 1700 + this.arng() * 1000;
      }
      if (a.t > 34) this.av = null;
    }

    doCrash(cause) {
      const r = this.r;
      if (r.mode === 'crash') return;
      if (r.grind) { r.grind = null; }
      r.ridge = false;
      const sp = Math.max(6, Math.hypot(r.vx, r.vy));
      const dir = Math.atan2(r.vy, r.vx);
      this.crash = {
        cause, t: 0,
        body: { x: r.x, y: r.y - 0.6, vx: Math.cos(dir) * sp * 0.55, vy: Math.min(-3, Math.sin(dir) * sp * 0.4 - 4), a: r.ang, va: -8 - Math.random() * 4 },
        sled: { x: r.x, y: r.y, vx: Math.cos(dir) * sp * 0.75, vy: Math.sin(dir) * sp * 0.4 - 2, a: r.ang, va: 6 },
      };
      if (cause === 'avalanche') { this.crash.body.vx = sp * 0.9; this.crash.body.vy = -6; }
      r.mode = 'crash';
      this.endCombo();
      this.emit('crash', { cause });
    }
    stepCrash(dt) {
      const c = this.crash, T = this.t;
      c.t += dt;
      for (const b of [c.body, c.sled]) {
        b.vy += P.g * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
        const gy = T.h(b.x);
        if (isFinite(gy) && b.y > gy) {
          b.y = gy;
          const m = T.slope(b.x);
          if (b.vy > 2) b.vy = -b.vy * 0.3; else b.vy = 0;
          b.vx *= 1 - Math.min(1, 2.2 * dt);
          b.va *= 1 - Math.min(1, 4 * dt);
          if (Math.abs(b.va) < 1.5) b.a += wrap(Math.atan(m) - b.a) * Math.min(1, 5 * dt);
        }
      }
      if (this.av && !this.av.done) { this.av.x += this.av.v * dt; }
      this.r.x = c.body.x; this.r.y = c.body.y + 0.6;
      if (c.t > 1.4) this.over = true;
    }

    // continue an interrupted run at a safe spot
    restoreAt(snap) {
      const x = Math.max(0, snap.x || 0);
      this.t.ensure(x + 200);
      // walk back to a safe spot if needed
      let sx = x;
      for (let k = 0; k < 400 && sx > 0 && !this.isSafeX(sx); k++) sx -= 1.5;
      const r = this.r;
      r.x = sx; r.y = this.t.h(sx); r.s = G.clamp(snap.s || 12, P.vmin, P.vmax); r.mode = 'ground'; r.ang = Math.atan(this.t.slope(sx));
      this.maxX = Math.max(sx, snap.x || 0);
      this.score = snap.score || 0;
      this.carry = snap.carry || 0;
      this.time = snap.time || 0;
      if (snap.stats) Object.assign(this.stats, snap.stats);
      this.stats.dist = Math.max(+this.stats.dist || 0, sx);
      this.stats.score = this.score;
      this.zoneIdx = G.zoneAt(sx).idx;
      this.nextAvX = Math.max(sx + 600, snap.nextAvX || 0);
      this.safe = { x: sx, s: r.s };
      for (const it of this.t.items) if (it.x < sx + 2) it.taken = true;
      for (const ch of this.t.chimneys) if (ch.x < sx) ch.done = true;
    }
    snapshot() {
      return { v: 1, seed: this.seed, x: this.safe.x, s: this.safe.s, score: this.score, carry: this.carry, time: this.time, stats: Object.assign({}, this.stats), nextAvX: this.nextAvX };
    }
  }
  G.World = World;

  // ---------- a simple player bot (tests, title screen) ----------
  // skill 0..1: how well it times jumps over rocks; flips: whether it tries backflips
  class Bot {
    constructor(world, opts) {
      this.w = world; this.o = Object.assign({ skill: 1, flips: true, maxFlips: 2, greedy: false }, opts || {});
      this.held = false; this.plan = 0; this.cool = 0; this.rng = G.RNG((world.seed ^ 0xB07) >>> 0);
    }
    setHold(v) { if (v && !this.held) this.w.press(); else if (!v && this.held) this.w.release(); this.held = v; }
    update(dt) {
      const w = this.w, r = w.r, T = w.t;
      if (w.over || r.mode === 'crash') { this.setHold(false); return; }
      this.cool -= dt;
      if (this.o.monkey) { if (this.cool <= 0) { this.setHold(!this.held); this.cool = this.rng() * (this.held ? 0.9 : 1.2); } return; }
      if (this.o.newbie) {
        // taps now and then (mostly short), sometimes holds a bit long, and jumps rocks late or early
        if (this.cool <= 0) {
          if (this.held) { this.setHold(false); this.cool = 0.4 + this.rng() * 1.6; }
          else { this.setHold(true); this.cool = this.rng() < 0.2 ? 0.3 + this.rng() * 0.3 : 0.06 + this.rng() * 0.1; }
        }
        if (!this.held && (r.mode === 'ground' || r.mode === 'grind')) {
          for (const k of T.rocks) { const d = k.x0 - r.x; if (d > 0 && d < r.s * 0.3 + 0.6 + (this.rng() - 0.5) * r.s * 0.4) { this.setHold(true); this.cool = 0.1; break; } }
        }
        return;
      }
      if (r.mode === 'ground' || r.mode === 'grind') {
        this.plan = 0;
        if (this.held) { this.setHold(false); return; }
        // rocks ahead: jump so the top of the arc is over them
        for (const k of T.rocks) {
          const d = k.x0 - r.x;
          if (d < 0 || d > 12) continue;
          const lead = r.s * 0.3 + 0.6 + (1 - this.o.skill) * (this.rng() - 0.5) * r.s * 0.8;
          if (d < lead) { this.setHold(true); return; }
        }
        // jump at the lips for bigger air (only when trying tricks)
        if (this.o.flips && r.mode === 'ground' && this.cool <= 0) {
          const p = T.pieceAt(r.x), i = T.pieces.indexOf(p), q = T.pieces[i + 1];
          if (p && q && p.x1 - r.x < r.s * 0.05 && (q.kind === 'gap' || q.y0 > p.y1 + 0.5) && this.rng() < 0.7) { this.setHold(true); this.cool = 0.5; return; }
        }
        return;
      }
      // in the air: decide how many flips fit
      if (!this.o.flips) { if (this.held) this.setHold(false); return; }
      if (this.plan === 0 && r.airT > 0.04) {
        const pth = T.path(r.x, r.y, r.vx, r.vy, 2);
        const tl = pth.t != null && pth.end === 'land' ? pth.t : 0;
        const n = Math.min(this.o.maxFlips, Math.floor((tl - 0.22) / 0.86));
        this.plan = n > 0 ? n : -1;
      }
      if (this.plan > 0) {
        const target = this.plan * TAU - 0.38;
        this.setHold(r.rot < target);
        if (r.rot >= target) this.plan = -1;
      } else if (this.held) this.setHold(false);
    }
  }
  G.Bot = Bot;
})();
