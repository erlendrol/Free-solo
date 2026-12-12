'use strict';
/* SKIHOPP — pure logic (also runs in node). Metres, x to the right, y up; the take-off edge is at (0, 0).
   Inrun: the jumper slides from the gate down the inrun. One button:
     press near the edge          = take-off (timing decides the pop)
     hold / release in the air    = lean forward / let the air push you back (keep the body angle in the band;
                                    gusts push it around)
     press just before touchdown  = telemark landing
   Result: distance (to 0.5 m), five judges' style marks (best and worst dropped) and points. */
(function () {
  const G = (window.G = window.G || {});
  const D2R = Math.PI / 180;
  const GRAV = 9.81;
  const K = 110, HS = 125;
  const STEP = 1 / 120;

  // ---------- the hill ----------
  const H = (G.HILL = { K, HS, INRUN: 98, GATE: 90 });
  (function buildHill() {
    // inrun, sampled every 0.5 m backwards from the edge: table (11°) -> transition -> 35°
    const angAt = (s) => (s < 6.5 ? 11 : s < 48 ? 11 + 24 * G.smooth((s - 6.5) / 41.5) : 35) * D2R;
    const ix = [0], iy = [0], ia = [angAt(0)];
    let x = 0, y = 0;
    for (let s = 0.5; s <= H.INRUN + 1e-6; s += 0.5) {
      const a = angAt(s - 0.25);
      x -= Math.cos(a) * 0.5; y += Math.sin(a) * 0.5;
      ix.push(x); iy.push(y); ia.push(angAt(s));
    }
    H.ix = ix; H.iy = iy; H.ia = ia;
    // landing hill, every 0.5 m from x = 0: knoll, steep landing slope, transition, flat outrun, slight rise
    const beta = (x) => (x < 30 ? 14 + 22 * Math.sin(Math.min(1, x / 30) * Math.PI / 2) : x < 96 ? 36 : x < 162 ? 36 * (1 - G.smooth((x - 96) / 66)) : x < 212 ? 0 : -5 * G.smooth((x - 212) / 30)) * D2R;
    const lx = [], ly = [], ld = [];
    let yy = -3.0, d = 0;
    for (let i = 0; i <= 600; i++) {
      const xx = i * 0.5;
      if (i > 0) { const b = beta(xx - 0.25); const dy = Math.tan(b) * 0.5; yy -= dy; d += Math.hypot(0.5, dy); }
      lx.push(xx); ly.push(yy); ld.push(d);
    }
    H.lx = lx; H.ly = ly; H.ld = ld; H.beta = beta;
    H.xMax = lx[lx.length - 1];
  })();
  // landing hill height at x (interpolated)
  H.y = function (x) {
    if (x <= 0) return H.ly[0];
    const f = x / 0.5, i = Math.floor(f);
    if (i >= H.ly.length - 1) return H.ly[H.ly.length - 1];
    return H.ly[i] + (H.ly[i + 1] - H.ly[i]) * (f - i);
  };
  H.slope = (x) => H.beta(Math.max(0, x));
  // distance measured along the hill (what the jump is scored on)
  H.dist = function (x) {
    if (x <= 0) return 0;
    const f = x / 0.5, i = Math.floor(f);
    if (i >= H.ld.length - 1) return H.ld[H.ld.length - 1];
    return H.ld[i] + (H.ld[i + 1] - H.ld[i]) * (f - i);
  };
  H.xAtDist = function (d) {
    let lo = 0, hi = H.ld.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (H.ld[m] < d) lo = m; else hi = m; }
    const f = (d - H.ld[lo]) / Math.max(1e-9, H.ld[hi] - H.ld[lo]);
    return (lo + G.clamp(f, 0, 1)) * 0.5;
  };
  // inrun position at s metres before the edge
  H.inrun = function (s) {
    const f = G.clamp(s, 0, H.INRUN) / 0.5, i = Math.min(H.ix.length - 2, Math.floor(f)), t = f - i;
    return { x: H.ix[i] + (H.ix[i + 1] - H.ix[i]) * t, y: H.iy[i] + (H.iy[i + 1] - H.iy[i]) * t, a: H.ia[i] + (H.ia[i + 1] - H.ia[i]) * t };
  };
  H.kX = H.xAtDist(K); H.hsX = H.xAtDist(HS);
  H.points = (d) => Math.max(0, 60 + (d - K) * 1.8);

  // aerodynamics: band centre of the body angle and its half width
  const A_OPT = 0.66, A_BAND = 0.17;
  const AERO = (G.HOPP_AERO = { KL: 0.0043, KD: 0.0028, POP: 1.9, POP0: 0.5 });
  H.A_OPT = A_OPT; H.A_BAND = A_BAND;

  class HoppSim {
    constructor(o) {
      o = o || {};
      this.rng = G.RNG(o.seed || 1);
      this.t = 0;
      this.acc = 0;
      this.phase = 'inrun';     // inrun -> air -> landed -> done (or 'fall' while sliding after a fall)
      this.s = H.GATE;          // metres before the edge
      this.v = 0;
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
      this.ang = 0;             // angle of the skis/body on the ground (rad, positive = nose down)
      this.a = 0.12; this.w = 0; // body angle control (0 = upright, ~0.66 = best V, > 0.92 = diving)
      this.hold = false;
      this.events = [];
      this.tEdge = null; this.tJump = null; this.takeoffQ = 0; this.takeoffErr = null; this.edgeSpeed = 0;
      this.lastPress = -1e9; this.flightT = 0;
      this.errSum = 0; this.errN = 0; this.outN = 0; this.maxH = 0;
      this.gust = 0; this.gustImp = 0; this.nextGust = 0.8 + this.rng() * 1.2;
      this.wind = G.clamp((this.rng() - 0.45) * 2.2, -1.2, 1.4);   // m/s, + = head wind (helps a little)
      this.landing = null; this.result = null; this.doneT = 0;
      this.startDelay = o.startDelay == null ? 0.6 : o.startDelay;
      this.pressCount = 0;
    }
    press() {
      if (this.hold) return;
      this.hold = true;
      this.pressCount++;
      if (this.phase === 'inrun') this.tryJump(true);
      else if (this.phase === 'air') {
        // a press after the first part of the flight can be the telemark (only the latest counts)
        if (this.flightT > 0.35) this.lastPress = this.t;
        if (this.tJump == null) this.tryJump(true);
      }
    }
    release() { this.hold = false; }
    timeToEdge() { return this.phase === 'inrun' ? (this.v > 0.1 ? this.s / this.v : 99) : 0; }
    heightAboveGround() { return this.y - H.y(this.x); }
    // seconds until the skis meet the slope at the current closing speed (99 = not closing)
    timeToTouch() {
      const b = H.slope(this.x + this.vx * 0.3);
      const closing = -this.vy - this.vx * Math.tan(b);
      return closing > 0.1 ? this.heightAboveGround() / closing : 99;
    }
    update(dt) {
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= STEP) { this.acc -= STEP; this.step(STEP); }
    }
    tryJump(byPress) {
      // the take-off window: 0.5 s before the edge to 0.15 s after it
      if (this.tJump != null) return;
      if (this.phase === 'inrun') {
        const te = this.timeToEdge();
        if (te > 0.5) return;            // too early: nothing happens yet (a press here is wasted)
        const P = H.inrun(this.s);
        this.x = P.x; this.y = P.y;
        this.vx = Math.cos(P.a) * this.v; this.vy = -Math.sin(P.a) * this.v;
        this.edgeSpeed = this.v;
        this.launch(-te, P.a, byPress);
      } else if (this.phase === 'air' && this.tEdge != null) {
        const late = this.t - this.tEdge;
        if (late > 0.15) return;
        this.launch(byPress ? late : 0.3, 11 * D2R, byPress);
      }
    }
    launch(err, surfAng, byPress) {
      const q = byPress ? G.clamp(1 - Math.abs(err) / 0.2, 0, 1) : 0;
      this.takeoffQ = q; this.takeoffErr = byPress ? err : null;
      // the pop: perpendicular to the surface, upwards
      const vp = AERO.POP0 + AERO.POP * Math.pow(q, 1.2);
      this.vx += Math.sin(surfAng) * vp; this.vy += Math.cos(surfAng) * vp;
      this.tJump = this.t;
      if (this.phase === 'inrun') { this.phase = 'air'; this.flightT = 0; this.a = 0.12; this.w = 0; this.tEdge = this.tEdge || this.t + Math.max(0, -err); }
      this.events.push({ type: 'jump', q, err, perfect: Math.abs(err) < 0.035 && byPress });
    }
    step(dt) {
      this.t += dt;
      switch (this.phase) {
        case 'inrun': {
          if (this.t < this.startDelay) return;
          const P = H.inrun(this.s);
          const acc = GRAV * Math.sin(P.a) - 0.03 * GRAV * Math.cos(P.a) - 0.0026 * this.v * this.v;
          this.v = Math.max(0, this.v + acc * dt);
          this.s -= this.v * dt;
          this.ang = P.a;
          if (this.s <= 0) {
            // over the edge without a take-off yet: airborne, the late window is still open
            this.s = 0;
            this.tEdge = this.t;
            this.edgeSpeed = this.v;
            this.x = 0; this.y = 0;
            this.vx = Math.cos(11 * D2R) * this.v; this.vy = -Math.sin(11 * D2R) * this.v;
            this.phase = 'air'; this.flightT = 0; this.a = 0.12; this.w = 0;
            this.events.push({ type: 'edge' });
          } else { const Q = H.inrun(this.s); this.x = Q.x; this.y = Q.y; }
          return;
        }
        case 'air': return this.stepAir(dt);
        case 'landed': case 'fall': return this.stepOutrun(dt);
        default: this.doneT += dt;
      }
    }
    stepAir(dt) {
      this.flightT += dt;
      if (this.tJump == null && this.tEdge != null && this.t - this.tEdge > 0.15) this.launch(0.3, 11 * D2R, false);
      // wind: a wandering push on the body angle plus gusts now and then
      const r = this.rng;
      this.nextGust -= dt;
      if (this.nextGust <= 0) {
        this.nextGust = 1.0 + r() * 1.6;
        this.gustImp = (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.75);
        this.events.push({ type: 'gust', dir: Math.sign(this.gustImp), k: Math.abs(this.gustImp) });
      }
      this.gustImp *= Math.exp(-dt / 0.45);
      this.gust += (-this.gust / 0.7) * dt + 0.4 * Math.sqrt(dt) * (r() * 2 - 1) * 1.7;
      const torque = 0.42 * this.gust + this.gustImp;
      // body angle: holding leans forward, releasing lets the air push you back (a little inertia)
      // in the last moments before touchdown the body is set for the landing: a press there is the telemark
      const ttd = this.timeToTouch();
      this.prep = this.flightT > 0.8 && ttd < 0.6;
      const target = this.prep ? 0 : this.hold ? 1.15 : -0.85;
      this.w += (target - this.w) * Math.min(1, dt / 0.11);
      this.a = G.clamp(this.a + (this.w + torque * (this.prep ? 0.2 : this.flightT > 0.25 ? 1 : 0.3)) * dt, 0, 1.08);
      // aerodynamics
      const e = (this.a - A_OPT) / A_BAND, qa = Math.exp(-0.5 * e * e);
      let kl = AERO.KL * (0.38 + 0.62 * qa) * (1 + 0.035 * this.wind), kd = AERO.KD * (1 + 1.1 * (1 - qa));
      if (this.a > 0.92) kl *= Math.max(0.15, 1 - (this.a - 0.92) * 6);
      const early = Math.min(1, this.flightT / 0.5);   // the V opens during the first half second
      kl *= 0.55 + 0.45 * early;
      const v = Math.hypot(this.vx, this.vy);
      const ax = -kd * v * this.vx - kl * v * this.vy;
      const ay = -GRAV - kd * v * this.vy + kl * v * this.vx;
      this.vx += ax * dt; this.vy += ay * dt;
      this.x += this.vx * dt; this.y += this.vy * dt;
      if (this.flightT > 0.4) { this.errSum += Math.max(0, Math.abs(e) - 0.8); this.errN++; if (Math.abs(e) > 1.6) this.outN++; }
      this.ang = Math.atan2(-this.vy, this.vx);
      const h = this.heightAboveGround();
      if (h > this.maxH) this.maxH = h;
      if (h <= 0 && this.flightT > 0.2) this.touchDown();
    }
    touchDown() {
      const x = this.x, gy = H.y(x), b = H.slope(x);
      this.y = gy;
      // velocity relative to the slope
      const tx = Math.cos(b), ty = -Math.sin(b);
      const along = this.vx * tx + this.vy * ty;
      const perp = Math.abs(-this.vx * ty + this.vy * tx);
      const dl = this.t - this.lastPress;
      let kind = 'two';
      if (dl >= 0.07 && dl <= 0.55) kind = 'telemark';
      else if (dl > 0.55 && dl <= 1.1) kind = 'early';
      const d = H.dist(x);
      let fall = false;
      if (this.a > 0.93) fall = true;
      if (perp > (kind === 'telemark' ? 10.5 : 9.2)) fall = true;
      if (d > HS + 7 && kind !== 'telemark') fall = true;
      if (d > HS + 14) fall = true;
      this.landing = { kind, fall, perp, d, dl };
      this.v = Math.max(8, along);
      this.phase = fall ? 'fall' : 'landed';
      this.landT = 0;
      this.dist = Math.floor(d * 2) / 2;
      this.events.push({ type: 'land', kind, fall, dist: this.dist, perp });
      this.score();
    }
    stepOutrun(dt) {
      this.landT += dt;
      const b = H.slope(this.x);
      const mu = this.phase === 'fall' ? 0.42 : 0.05;
      const brake = this.x > 175 ? 2.8 : 0;
      this.v = Math.max(0, this.v + (GRAV * Math.sin(b) - mu * GRAV * Math.cos(b) - 0.002 * this.v * this.v - brake) * dt);
      this.x = Math.min(H.xMax - 2, this.x + this.v * Math.cos(b) * dt);
      this.y = H.y(this.x);
      this.ang = b;
      if ((this.landT > 3.2 && this.v < 22) || this.landT > 5 || this.v < 1) { this.phase = 'done'; this.events.push({ type: 'done' }); }
    }
    score() {
      const r = this.rng, L = this.landing;
      const flightErr = this.errN ? this.errSum / this.errN : 0;
      const outFrac = this.errN ? this.outN / this.errN : 0;
      let base = 19.6 - (1 - this.takeoffQ) * 1.1 - Math.min(3, flightErr * 2.2 + outFrac * 3);
      if (L.fall) base = 8.5 + r() * 1.5;
      else if (L.kind === 'early') base -= 1.0;
      else if (L.kind === 'two') base -= 2.0;
      if (!L.fall && L.d > HS) base -= Math.min(1.5, (L.d - HS) * 0.12);   // a heavy landing far down
      const judges = [];
      for (let i = 0; i < 5; i++) judges.push(G.clamp(Math.round((base + (r() + r() + r() - 1.5) * 0.45) * 2) / 2, 0, 20));
      const sorted = judges.slice().sort((a, b) => a - b);
      const style = sorted[1] + sorted[2] + sorted[3];
      const distPts = Math.round(H.points(this.dist) * 10) / 10;
      const total = Math.round((distPts + style) * 10) / 10;
      this.result = { dist: this.dist, judges, drop: [judges.indexOf(sorted[0]), judges.lastIndexOf(sorted[4])], style, distPts, total, kind: L.kind, fall: L.fall, takeoffQ: this.takeoffQ, edgeKmh: this.edgeSpeed * 3.6, wind: this.wind, maxH: this.maxH };
    }
  }
  G.HoppSim = HoppSim;

  // ---------- CPU / test bot: same buttons as a player ----------
  const BOT = [
    { take: 0.085, obs: 0.075, react: 0.2, hyst: 0.07, land: 0.16 },   // LETT
    { take: 0.05, obs: 0.05, react: 0.16, hyst: 0.05, land: 0.1 },     // MIDDELS
    { take: 0.022, obs: 0.022, react: 0.1, hyst: 0.035, land: 0.05 },   // VANSKELIG
  ];
  class HoppBot {
    constructor(sim, level, seed, skill) {
      this.sim = sim;
      const P = Object.assign({}, BOT[G.clamp(level == null ? 1 : level, 0, 2)]);
      const k = 1 - (skill || 0) * 6;    // a better rival has smaller errors
      for (const key of ['take', 'obs', 'hyst', 'land']) P[key] *= k;
      this.P = P;
      this.r = G.RNG(seed || 7);
      this.takeAt = this.r.gauss() * P.take;
      this.landAt = 0.24 + this.r.gauss() * P.land;
      this.nextThink = 0;
      this.mode = 'wait';
      this.lazy = false;
    }
    update(dt) {
      const s = this.sim, P = this.P;
      if (s.phase === 'inrun') {
        if (!s.hold && s.timeToEdge() > 0 && s.timeToEdge() <= -this.takeAt) s.press();
        if (s.v > 0 && s.s < 0.4 && this.takeAt > 0) { /* late press is handled in the air */ }
        return;
      }
      if (s.phase !== 'air') { if (s.hold) s.release(); return; }
      if (s.tJump == null) { if (s.tEdge != null && s.t - s.tEdge >= this.takeAt) s.press(); return; }
      // landing: release, then press about landAt seconds before touchdown
      const ttd = s.timeToTouch();
      if (this.mode === 'land') return;
      if (ttd < this.landAt + 0.12 && s.flightT > 1) {
        if (s.hold) { s.release(); return; }
        if (ttd < this.landAt) { s.press(); this.mode = 'land'; }
        return;
      }
      // balance: look every reaction interval, aim for the middle of the band
      this.nextThink -= dt;
      if (this.nextThink > 0) return;
      this.nextThink = P.react * (0.6 + this.r() * 0.8);
      const aObs = s.a + this.r.gauss() * P.obs + s.w * 0.1;
      if (aObs < A_OPT - P.hyst) { if (!s.hold) s.press(); }
      else if (aObs > A_OPT + P.hyst * 0.5) { if (s.hold) s.release(); }
    }
  }
  G.HoppBot = HoppBot;
})();
