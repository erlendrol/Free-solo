'use strict';
/* SKISKYTING — pure logic (also runs in node). Sprint in miniature: 200 m out, five shots prone at the range,
   one 40 m penalty loop per miss, 200 m home.
   Skiing: alternate left/right on the rhythm like the skating; hold (no tapping) = tuck on the downhills.
   Every push raises the heart rate, uphill pushes most; gliding and tucking lets it fall.
   Range: the sight sways with breathing and pulse (the higher the heart rate, the more). Press and hold to
   hold your breath (the sway settles, but not for ever), release to fire. */
(function () {
  const G = (window.G = window.G || {});
  const STEP = 1 / 120;
  const GRAV = 9.81;
  const RANGE = 200, LEN = 400, LOOP = 40;
  // terrain control points (course metres, elevation metres)
  const PTS = [
    [0, 0], [20, 0], [55, 5.5], [75, 6], [115, -1], [140, -1.5], [165, 2.5], [180, 2.5], [196, 0], [204, 0],
    [218, 0], [252, 6], [268, 6.5], [305, -1], [330, -1], [355, 3], [372, 3], [394, 0], [430, 0],
  ];
  const BI = (G.BIATHLON = { RANGE, LEN, LOOP, PTS, C0: 0.12, C1: 0.0095, TUCK: 0.42, P0: 1.85, VMAX: 11, SW0: 2.2, SW1: 4.2 });
  BI.e = function (s) {
    if (s <= PTS[0][0]) return PTS[0][1];
    for (let i = 1; i < PTS.length; i++) {
      if (s <= PTS[i][0]) {
        const [s0, e0] = PTS[i - 1], [s1, e1] = PTS[i];
        const t = (s - s0) / (s1 - s0);
        return e0 + (e1 - e0) * (0.5 - 0.5 * Math.cos(Math.PI * t));
      }
    }
    return PTS[PTS.length - 1][1];
  };
  BI.slope = (s) => (BI.e(s + 0.5) - BI.e(s - 0.5));          // rise per metre
  BI.T = (v) => 0.3 + 0.022 * v;                              // stride rhythm (s)

  class BiathlonSim {
    constructor(o) {
      o = o || {};
      this.rng = G.RNG(o.seed || 1);
      this.t = 0; this.acc = 0;
      this.phase = 'ready';           // ready -> ski -> range -> loop -> ski -> fin
      this.tStart = 1.2;
      this.s = 0; this.v = 0; this.hr = 92; this.held = 0; this.heldT = 0;
      this.lastFoot = -1; this.lastPush = -1e9; this.slipT = 0; this.lastInput = 0; this.auto = false; this.autoT = 0;
      this.leg = 1; this.loopLeft = 0; this.loopDone = 0; this.loopProg = 0; this.misses = 0;
      this.shots = [];                // true/false per shot
      this.events = [];
      this.time = null; this.rangeT0 = null; this.rangeTime = 0;
      this.tuck = false; this.q = 0; this.pushes = 0; this.qSum = 0; this.slips = 0;
      this.hrIn = 0;
      this.trace = [];                // [t, s, mode] every 0.1 s, for a ghost
      this.traceT = 0;
      this.autoHelp = o.autoHelp !== false;
      // range state
      this.aim = { j: 0, x: 0, y: 0, m: 1, holdT: 0, phase: 'down', pt: 0, rec: 0, tShot: 0, fx: 0, fy: 0 };
      this.ph = [this.rng() * 6.28, this.rng() * 6.28, this.rng() * 6.28, this.rng() * 6.28];
    }
    // input: press with a foot (0/1; on the range any press), and the number of fingers held
    press(foot) {
      this.lastInput = this.t;
      if (this.phase === 'range') { this.rangePress(); return; }
      if (this.phase !== 'ski' && this.phase !== 'loop') return;
      this.stride(foot, false);
    }
    setHeld(n) {
      const was = this.held;
      this.held = n;
      if (n > 0) this.lastInput = this.t;
      if (this.phase === 'range' && was > 0 && n === 0) this.rangeRelease();
    }
    slopeHere() { return this.phase === 'loop' ? 0 : BI.slope(this.s); }
    stride(foot, auto) {
      const t = this.t;
      if (this.slipT > 0) return;
      const T = BI.T(this.v);
      let q;
      if (this.lastFoot < 0) q = auto ? 0.3 : 0.85;
      else {
        if (foot === this.lastFoot && !auto) { this.v = Math.max(0, this.v - 0.1); this.events.push({ type: 'wrong' }); return; }
        const dt = t - this.lastPush;
        if (dt < 0.5 * T && !auto && this.v >= 4) { this.v = Math.max(0, this.v - 0.2); this.slipT = 0.25; this.lastPush = t; this.lastFoot = foot; this.slips++; this.events.push({ type: 'slip' }); return; }
        if (dt < 0.5 * T) q = 0.25;
        else if (dt >= T) q = Math.max(0.5, 1 - Math.max(0, dt - T - 0.05) / Math.max(0.6 * T, 0.32));
        else q = G.clamp(1 - Math.max(0, T - dt - 0.05) / (0.4 * T), 0, 1);
        if (auto) q = 0.6;
      }
      const sl = this.slopeHere();
      // pushing is pointless when you are already going faster than you can skate (steep downhill)
      const dv = BI.P0 * q * q * Math.max(0, 1 - this.v / BI.VMAX);
      this.v += dv;
      this.hr = Math.min(192, this.hr + (1.3 + Math.max(0, sl) * 16) * (0.5 + 0.5 * q));
      this.lastPush = t; this.lastFoot = foot; this.q = q; this.pushes++; this.qSum += q; this.lastGood = t;
      if (!auto) this.auto = false;
      this.events.push({ type: 'push', foot, q, perfect: q > 0.93 });
    }
    // ---------- range ----------
    rangePress() {
      const A = this.aim;
      if (A.phase !== 'aim') return;
      A.holding = true; A.holdT = 0;
    }
    rangeRelease() {
      const A = this.aim;
      if (A.phase !== 'aim' || !A.holding) return;
      A.holding = false;
      this.fire();
    }
    fire() {
      const A = this.aim;
      const d = Math.hypot(A.x, A.y);
      const hit = d <= 1.0;
      this.shots.push(hit);
      if (!hit) this.misses++;
      A.phase = 'recoil'; A.pt = 0; A.tShot = this.t; A.lastD = d; A.lastX = A.x; A.lastY = A.y;
      this.events.push({ type: 'shot', j: A.j, hit, d });
    }
    swayAmp() {
      const A = this.aim;
      const base = BI.SW0 + BI.SW1 * G.clamp((this.hr - 70) / 120, 0, 1.1);
      const breathe = 1 + 0.32 * Math.sin((this.t * 2 * Math.PI) / 3.4);
      return base * breathe * A.m;
    }
    stepRange(dt) {
      const A = this.aim;
      A.pt += dt;
      this.hr = Math.max(70, this.hr - (this.hr - 70) * 0.03 * dt - 1.2 * dt);
      if (A.phase === 'down') { if (A.pt > 0.9) { A.phase = 'aim'; A.pt = 0; A.aimT = 0; this.events.push({ type: 'ready', j: A.j }); } }
      // the breath: holding settles the sway to a quarter in ~0.35 s; after ~3 s it starts to shake
      if (A.holding) {
        A.holdT += dt;
        const target = A.holdT < 3.0 ? 0.24 : 0.24 + (A.holdT - 3.0) * 0.55;
        A.m += (target - A.m) * Math.min(1, dt / 0.32);
      } else A.m += (1 - A.m) * Math.min(1, dt / 0.25);
      const amp = this.swayAmp(), t = this.t, p = this.ph;
      const sx = Math.sin(t * 1.9 + p[0]) * 0.75 + Math.sin(t * 5.3 + p[1]) * 0.25;
      const sy = Math.cos(t * 1.55 + p[2]) * 0.6 + Math.sin(t * 4.4 + p[3]) * 0.3;
      // a small kick with every heartbeat
      const beat = (t * this.hr / 60) % 1, kick = Math.exp(-beat * 9) * 0.22 * G.clamp((this.hr - 60) / 100, 0.2, 1.2);
      A.fx = sx * amp; A.fy = sy * amp + kick * A.m;
      if (A.phase === 'aim') {
        A.aimT += dt;
        A.x = A.fx; A.y = A.fy;
        // nobody stalls the event: a shot goes off by itself after 9 s
        if (A.aimT > 6 && !A.holding) this.fire();
        if (A.holding && A.holdT > 6) { A.holding = false; this.fire(); }
      } else if (A.phase === 'recoil') {
        const k = Math.exp(-A.pt * 7);
        A.x = A.lastX + A.fx * (1 - k) * 0.3; A.y = A.lastY - 1.6 * k * (A.pt < 0.08 ? A.pt / 0.08 : 1);
        if (A.pt > 0.42) {
          A.j++;
          if (A.j >= 5) { this.leaveRange(); return; }
          A.phase = 'move'; A.pt = 0;
        }
      } else if (A.phase === 'move') {
        // the sight travels to the next target
        A.x = A.fx; A.y = A.fy;
        if (A.pt > 0.3) { A.phase = 'aim'; A.pt = 0; A.aimT = 0; }
      }
    }
    leaveRange() {
      this.rangeTime = this.t - this.rangeT0;
      this.loopLeft = this.misses;
      this.phase = this.misses ? 'loop' : 'ski';
      this.leg = 2;
      this.v = 2.5; this.lastFoot = -1; this.lastPush = this.t;
      this.events.push({ type: 'leave', misses: this.misses, rangeTime: this.rangeTime });
    }
    mode() { return this.phase === 'range' ? 'range' : this.phase === 'loop' ? 'loop' : this.phase === 'fin' ? 'fin' : 'ski'; }
    update(dt) {
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= STEP) { this.acc -= STEP; this.step(STEP); }
    }
    step(dt) {
      this.t += dt;
      if (this.phase === 'ready') { if (this.t >= this.tStart) { this.phase = 'ski'; this.t0 = this.t; this.lastInput = this.t; this.events.push({ type: 'go' }); } return; }
      this.traceT -= dt;
      if (this.traceT <= 0 && this.time == null) { this.traceT = 0.1; this.trace.push([+(this.t - this.t0).toFixed(2), +this.s.toFixed(2), this.mode(), +this.loopProg.toFixed(1)]); }
      if (this.phase === 'range') { this.v = Math.max(0, this.v - 6 * dt); this.stepRange(dt); return; }
      if (this.phase === 'fin') { this.v = Math.max(0, this.v - 2.5 * dt); this.s += this.v * dt; return; }
      if (this.slipT > 0) this.slipT -= dt;
      // tuck = holding without tapping
      if (this.held > 0) this.heldT += dt; else this.heldT = 0;
      this.tuck = this.heldT > 0.18;
      const sl = this.slopeHere();
      const sin = sl / Math.sqrt(1 + sl * sl);
      const c1 = BI.C1 * (this.tuck ? BI.TUCK : 1);
      this.v += (-GRAV * sin - BI.C0 - c1 * this.v * this.v) * dt;
      if (this.v < 0) this.v = 0;
      // heart rate falls back towards rest, faster when tucking or gliding
      this.hr = Math.max(70, this.hr - (this.hr - 70) * (this.tuck ? 0.16 : 0.075) * dt);
      // a skier who stopped tapping shuffles on slowly (no soft-lock)
      if (this.autoHelp && (this.auto || this.t - Math.max(this.lastGood || 0, this.tuck ? this.lastInput : 0, this.t0) > 2.5)) {
        this.auto = true;
        this.autoT -= dt;
        if (this.autoT <= 0) { this.autoT = 0.5; this.stride(this.lastFoot === 0 ? 1 : 0, true); }
      }
      if (this.v < 0.9) this.v = 0.9;    // never stop or slide backwards: a slow herringbone walk at worst
      const ds = this.v * dt;
      if (this.phase === 'loop') {
        this.loopProg += ds;
        if (this.loopProg >= LOOP) {
          this.loopProg -= LOOP; this.loopDone++; this.loopLeft--;
          this.events.push({ type: 'loop', left: this.loopLeft });
          if (this.loopLeft <= 0) { this.phase = 'ski'; this.loopProg = 0; }
        }
        return;
      }
      const s0 = this.s;
      this.s += ds;
      if (this.leg === 1 && s0 < RANGE && this.s >= RANGE) {
        this.s = RANGE; this.phase = 'range'; this.rangeT0 = this.t; this.hrIn = this.hr;
        this.aim.phase = 'down'; this.aim.pt = 0; this.aim.j = 0; this.aim.m = 1; this.aim.holding = this.held > 0 && false;
        this.events.push({ type: 'range', hr: this.hr });
      }
      if (this.leg === 2 && this.s >= LEN) {
        this.time = this.t - (this.s - LEN) / Math.max(0.1, this.v) - this.t0;
        this.phase = 'fin';
        this.trace.push([+this.time.toFixed(2), LEN, 'fin', 0]);
        this.events.push({ type: 'finish', time: this.time });
      }
      if (this.time == null && this.t - this.t0 > 300) { this.time = 300; this.dnf = true; this.phase = 'fin'; this.events.push({ type: 'finish', time: 300 }); }
    }
    // the ghost: where a trace was at time t (s, mode, loop progress)
    static ghostAt(trace, t) {
      if (!trace || !trace.length) return null;
      let lo = 0, hi = trace.length - 1;
      if (t >= trace[hi][0]) return { s: trace[hi][1], mode: trace[hi][2], lp: trace[hi][3] };
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (trace[m][0] <= t) lo = m; else hi = m; }
      const a = trace[lo], b = trace[hi], f = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return { s: a[1] + (b[1] - a[1]) * (a[2] === b[2] ? f : 0), mode: a[2], lp: a[3] + (b[3] - a[3]) * (a[2] === b[2] ? f : 0) };
    }
  }
  G.BiathlonSim = BiathlonSim;

  // ---------- CPU / test bot ----------
  const BOT = [
    { sd: 0.1, thr: 0.95, obs: 0.45, settle: 0.4, ease: 0, tuck: 0.6, dly: 0.26, maxHold: 1.5 },
    { sd: 0.065, thr: 0.75, obs: 0.3, settle: 0.5, ease: 18, tuck: 0.85, dly: 0.18, maxHold: 2.1 },
    { sd: 0.038, thr: 0.55, obs: 0.15, settle: 0.6, ease: 32, tuck: 1, dly: 0.12, maxHold: 2.8 },
  ];
  class BiathlonBot {
    constructor(sim, level, seed, skill) {
      this.sim = sim;
      const P = Object.assign({}, BOT[G.clamp(level == null ? 1 : level, 0, 2)]);
      const kk = 1 - (skill || 0) * 6;
      P.sd *= kk; P.obs *= kk;
      this.P = P;
      this.r = G.RNG(seed || 5);
      this.off = this.r.gauss() * P.sd;
      this.holding = false;
      this.wantTuck = this.r() < P.tuck;
    }
    update() {
      const s = this.sim, P = this.P;
      if (s.phase === 'ready' || s.phase === 'fin') { if (this.holding) { this.holding = false; s.setHeld(0); } return; }
      if (s.phase === 'range') {
        const A = s.aim;
        if (this.wasSki) { this.wasSki = false; if (this.holding) { this.holding = false; s.setHeld(0); } }
        if (A.phase !== 'aim') { this.fireAt = null; return; }
        if (!this.holding) { if (A.aimT > 0.15 + this.r() * 0.2) { this.holding = true; s.setHeld(1); s.press(0); this.settle = P.settle * (0.8 + this.r() * 0.5); } return; }
        if (this.fireAt != null) { if (s.t >= this.fireAt) { this.holding = false; this.fireAt = null; s.setHeld(0); } return; }
        const seen = Math.hypot(A.x + this.r.gauss() * P.obs, A.y + this.r.gauss() * P.obs);
        if ((A.holdT > this.settle && seen < P.thr) || A.holdT > P.maxHold) this.fireAt = s.t + P.dly * (0.7 + this.r() * 0.6);
        return;
      }
      this.wasSki = true;
      const sl = s.slopeHere();
      // ease off before the range to bring the pulse down (better shooters do this more)
      const easing = s.leg === 1 && s.phase === 'ski' && s.s > BI.RANGE - P.ease && P.ease > 0 && s.v > 3.2;
      const tuckNow = this.wantTuck && ((sl < -0.05 && s.v > 5.5) || easing);
      if (tuckNow) { if (!this.holding) { this.holding = true; s.setHeld(1); } return; }
      if (this.holding) { this.holding = false; s.setHeld(0); }
      const T = BI.T(s.v);
      if (s.lastFoot < 0 || s.t - s.lastPush >= T + this.off) {
        s.press(s.lastFoot === 0 ? 1 : 0);
        this.off = this.r.gauss() * P.sd;
      }
    }
  }
  G.BiathlonBot = BiathlonBot;

  // a whole race with a bot (CPU rivals in hot-seat play): returns {time, misses, shots, rangeTime, trace}
  G.simBiathlon = function (level, seed, skill) {
    const s = new BiathlonSim({ seed });
    const b = new BiathlonBot(s, level, seed * 31 + 7, skill);
    let n = 0;
    while (s.time == null && n < 120 * 400) { b.update(); s.step(STEP); n++; }
    return { time: s.time, misses: s.misses, shots: s.shots.slice(), rangeTime: s.rangeTime, trace: s.trace, hrIn: s.hrIn, dnf: !!s.dnf };
  };
})();
