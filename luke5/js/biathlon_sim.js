'use strict';
/* SKISKYTING — simulation (pure logic, also runs in node): the athlete's body, the two control schemes for skiing,
   the range (sway, breath, pulse, wind, trigger), human-like bots for both, the rivals and the race.

   BODY (real units). Power P = effort x CP (critical power). Speed from the force balance: propulsion P*eff/v (eff
   falls towards 0 at ~13.5 m/s: you cannot push faster than your skis glide), gravity along the gradient, snow
   friction, air drag (upright 0.50 m2, gliding 0.44, tuck 0.25). Corners above the speed they allow are braked.
   W' ("OVERSKUDD"): the anaerobic reserve. Above CP it drains by (P - CP); below it refills (faster the lower the
   effort: tau 70 s at rest, ~340 s at CP). Empty = "stiv" (max 86 % of CP until 15 % has come back).
   Heart rate follows the effort (and how empty the reserve is) with lag: up tau 18 s, down 32 s; on the mat it
   falls towards ~92-102 bpm with tau 30 s.

   CONTROL (one finger, no stick). STAV (default): HOLD = race pace (92 % of CP, sustainable);
   TAP IN RHYTHM with the poles = ATTACK (145 % of CP, burns the reserve; each tap is a pole plant, and the timing
   against the skier's stride sets how much of it becomes speed); LIFT = glide, tuck on the descents (recover).
   DRAG (prototype, kept as an option): hold and slide up/down = effort 42-142 % of CP; lift = glide/tuck.

   RANGE (real time). The sight = your aim (the finger, relative) + breathing (frozen while you hold your breath)
   + heartbeat kicks + body tremor (an OU process) + recoil. Holding your breath works for ~4-6.5 s (shorter at a
   high pulse), then the shaking grows and you must breathe. Lifting the finger fires: its speed at that moment
   jerks the shot. Wind (mean + gusts) pushes the bullet 7 mm per m/s across 50 m. Hit zones: prone 45 mm,
   standing 115 mm (the black disc). */
(function () {
  const G = (window.G = window.G || {});
  const BI = (G.BI = G.BI || {});
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const gauss = (r) => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  BI.gauss = gauss;

  const PH = (BI.PHYS = { g: 9.81, rho: 1.32, mu: 0.027, cdaUp: 0.5, cdaGlide: 0.44, cdaTuck: 0.25, vProp: 13.5, aTurn: 5.2, fMax: 300 });
  BI.TGT = { spacing: 180, rProne: 22.5, rStand: 57.5, rBlack: 57.5, tol: 1.5, mmPerMs: 8.5 };
  BI.fmtTime = function (s, tenths) {
    if (!isFinite(s)) return '--';
    s = Math.max(0, s);
    const m = Math.floor(s / 60), r = s - m * 60;
    const rs = tenths === false ? String(Math.floor(r)).padStart(2, '0') : (Math.floor(r * 10) / 10).toFixed(1).padStart(4, '0').replace('.', KAL.t(',', '.'));
    return m + ':' + rs;
  };
  BI.fmtBehind = function (d) {
    if (!isFinite(d)) return '';
    if (Math.abs(d) < 0.05) return KAL.t('±0,0', '±0.0');
    const sg = d < 0 ? '−' : '+';
    d = Math.abs(d);
    if (d < 60) return sg + (Math.floor(d * 10) / 10).toFixed(1).replace('.', KAL.t(',', '.'));
    return sg + BI.fmtTime(d);
  };

  // ======================================================================== the body
  class Body {
    constructor(o) {
      o = o || {};
      this.m = o.m || 75; this.CP = o.CP || 350; this.W0 = o.W0 || 21000; this.W = this.W0;
      this.hrMax = o.hrMax || 191; this.hrMin = 58; this.hr = o.hr0 || 96; this.v = o.v0 || 0;
      this.P = 0; this.tuck = 0; this.blown = 0; this.e = 0; this.dist = 0;
    }
    get wf() { return clamp(this.W / this.W0, 0, 1); }
    // dt real s; g gradient; k curvature (1/m); e effort (x CP); eta propulsion efficiency; tuck 0/1;
    // stop = metres left to a stop (brakes to arrive at ~0), or null
    step(dt, g, k, e, eta, tuck, stop) {
      if (this.W <= 0) this.blown = 1; else if (this.W > this.W0 * 0.15) this.blown = 0;
      let P = Math.max(0, e) * this.CP;
      if (this.blown) P = Math.min(P, 0.86 * this.CP);
      const braking = stop != null && stop < (this.v * this.v) / (2 * 1.6) + 1.5;
      // no input when slow: shuffle on at a low effort (never stalls on a climb)
      if (!braking && this.v < 1.3 && P < 0.38 * this.CP) P = 0.38 * this.CP;
      if (braking) P = Math.min(P, 0.25 * this.CP);
      this.tuck += ((tuck && P < 1 ? 1 : 0) - this.tuck) * (1 - Math.exp(-dt * 5));
      const cosT = 1 / Math.sqrt(1 + g * g), sinT = g * cosT;
      const v = this.v, m = this.m;
      const eff = Math.max(0, 1 - Math.pow(v / PH.vProp, 3));
      let F = P > 0 ? (P * eff * (eta == null ? 1 : eta)) / Math.max(v, 0.7) : 0;
      F = Math.min(F, PH.fMax * Math.min(1.5, 0.4 + Math.max(e, 0.38)));
      const cda = P > 1 && this.tuck < 0.5 ? PH.cdaUp : PH.cdaGlide + (PH.cdaTuck - PH.cdaGlide) * this.tuck;
      const drag = m * PH.g * sinT + PH.mu * m * PH.g * cosT * (v > 0.02 ? 1 : 0) + 0.5 * PH.rho * cda * v * v;
      let nv = v + ((F - drag) / m) * dt;
      if (nv < 0) nv = 0;
      const vt = Math.sqrt(PH.aTurn / Math.max(1e-4, Math.abs(k || 0)));
      if (nv > vt) nv = Math.max(vt, nv - 3.5 * dt);
      if (braking) { const want = Math.sqrt(Math.max(0, 2 * 1.6 * Math.max(0, stop - 0.5))); if (nv > want) nv = Math.max(want, nv - 3 * dt); }
      this.v = nv;
      this.dist += nv * dt;
      // the reserve
      if (P > this.CP) this.W -= (P - this.CP) * dt;
      else { const x = P / this.CP, tau = 70 + 270 * x * x; this.W += (this.W0 - this.W) * (1 - Math.exp(-dt / tau)); }
      if (this.W < 0) this.W = 0;
      // heart rate
      const x = P / this.CP;
      const hrT = Math.min(this.hrMax, this.hrMin + (this.hrMax - this.hrMin) * clamp(0.28 + 0.62 * x, 0, 1) + (1 - this.wf) * 14);
      this.hr += (hrT - this.hr) * (1 - Math.exp(-dt / (hrT > this.hr ? 18 : 32)));
      this.P = P; this.e = e;
    }
    // on the mat: the pulse settles
    rest(dt, target) { this.hr += (target - this.hr) * (1 - Math.exp(-dt / 30)); const tau = 70; this.W += (this.W0 - this.W) * (1 - Math.exp(-dt / tau)); this.P = 0; this.v = 0; }
  }
  BI.Body = Body;

  // natural stride period (game seconds): quicker on the climbs (V1), longer on the flat (V2)
  BI.strideT = (grade, v) => clamp(0.86 - 1.8 * Math.max(0, grade) + 0.015 * Math.max(0, 4 - v), 0.6, 0.92);

  // ======================================================================== control schemes
  const E_CRUISE = 0.92, E_ATTACK = 1.45;
  BI.E_CRUISE = E_CRUISE; BI.E_ATTACK = E_ATTACK;
  class SkiCtrl {
    constructor(scheme, o) {
      o = o || {};
      this.scheme = scheme === 'drag' ? 'drag' : 'stav';
      this.R = o.range || 70;            // drag: px for half the range
      this.down = false; this.y = 0; this.refY = 0;
      this.t = 0; this.phase = 0; this.T = 0.8;
      this.mode = 'glide'; this.attackUntil = -1; this.strideUntil = -1; this.q = 0.7; this.lastPress = -9; this.lastRelease = -9; this.lastStroke = -9;
      this.e = 0; this.eta = 1; this.tuck = 0;
      this.events = []; this.strokes = 0; this.perfect = 0; this.taps = 0;
    }
    press(t, y) {
      if (this.down) return;
      this.down = true; this.y = this.refY = y || 0; this.taps++;
      if (this.scheme === 'drag') { this.lastPress = t; return; }
      const rhythm = t < this.strideUntil;
      if (rhythm) {
        // a pole plant: timing against the stride (the skier is ready when the phase comes round to 1; just after
        // an automatic plant counts as a late plant on that one)
        let q, err;
        if (this.phase < 0.35 && this.lastAuto) err = this.phase * this.T;
        else if (this.phase < 0.45) err = null;
        else err = (this.phase - 1) * this.T;
        q = err == null ? 0.1 : Math.exp(-Math.pow(err / (err < 0 ? 0.11 : 0.2), 2));
        this.q = this.q * 0.45 + q * 0.55;
        this.mode = 'attack'; this.attackUntil = t + 1.45 * this.T; this.phase = 0;
        this.stroke(t, q, true);
      } else if (this.mode === 'glide' || t - this.lastStroke > 0.5 * this.T) {
        this.mode = 'cruise'; this.phase = 0; this.stroke(t, 0.75, false);
      }
      this.lastPress = t;
    }
    move(t, y) { if (this.down) this.y = y; }
    release(t) { if (!this.down) return; this.down = false; this.lastRelease = t; }
    stroke(t, q, attack) { this.lastStroke = t; this.lastAuto = !attack; this.strideUntil = t + 1.5 * this.T; this.strokes++; if (q > 0.8 && attack) this.perfect++; this.events.push({ type: 'stroke', t, q, attack }); }
    // per frame (game time): v (m/s), grade (physics)
    update(t, dt, v, grade) {
      this.t = t;
      this.T = BI.strideT(grade, v);
      if (this.scheme === 'drag') {
        if (this.down) {
          const k = clamp((this.refY - this.y) / this.R, -1, 1);
          this.e = clamp(E_CRUISE + k * 0.5, 0.42, 1.42); this.eta = 1; this.mode = this.e > 1.05 ? 'attack' : 'cruise';
          this.phase += dt / this.T;
          if (this.phase >= 1) { this.phase -= 1; this.stroke(t, 1, this.e > 1.05); }
        } else { this.mode = 'glide'; this.e = 0; this.eta = 1; this.phase = Math.min(1, this.phase + dt / this.T); }
      } else {
        if (this.mode === 'attack' && t > this.attackUntil) this.mode = this.down ? 'cruise' : 'glide';
        if (this.mode === 'cruise' && !this.down && t - this.lastRelease > 0.12) this.mode = 'glide';
        if (this.mode === 'glide' && this.down && t - this.lastPress > 0.05) { this.mode = 'cruise'; this.phase = 0; }
        this.phase += dt / this.T;
        if (this.mode === 'cruise') {
          if (this.phase >= 1) { this.phase -= 1; this.stroke(t, 0.75, false); }
          this.e = E_CRUISE; this.eta = 1;
        } else if (this.mode === 'attack') {
          // between taps you still work; waiting past the ready point loses cadence
          this.e = E_ATTACK;
          this.eta = Math.min(1.05, 0.45 + 0.6 * this.q) * (this.phase > 1.05 ? 1 / (1 + (this.phase - 1.05) * 1.5) : 1);
        } else { this.e = 0; this.eta = 1; if (t > this.strideUntil && this.phase > 1) this.phase = 1; }
      }
      this.tuck = this.mode === 'glide' && v > 4.2 && grade < 0.02 ? 1 : 0;
      return this;
    }
  }
  BI.SkiCtrl = SkiCtrl;

  // ======================================================================== ski bots (human-like, for tests and demos)
  // pacing policy + timing noise. info: { grade, ahead (grade ~30 m real ahead), toStop (real m to the range mat or
  // finish, or 1e9), last (final lap), toFinish }
  const SKI_LV = {
    random: { sd: 0.3, attackG: 9, keepW: 0, tuck: false, ease: 0, push: 0, rand: true },
    novice: { sd: 0.17, attackG: 0.06, keepW: 0.1, tuck: 0.5, ease: 0, push: 0, wobble: 0.25, attackP: 0.35 },
    good: { sd: 0.075, attackG: 0.045, keepW: 0.3, tuck: 1, ease: 140, push: 350, attackP: 1 },
    expert: { sd: 0.035, attackG: 0.03, keepW: 0.22, tuck: 1, ease: 180, push: 700, attackP: 1 },
  };
  BI.SKI_LV = SKI_LV;
  class SkiBot {
    constructor(level, rng) { this.L = SKI_LV[level] || SKI_LV.good; this.level = level; this.r = rng || Math.random; this.want = 'cruise'; this.next = 0; this.err = 0; this.relAt = -1; this.dragY = 0; this.decideT = 0; this.flip = 0; }
    act(t, dt, C, B, info) {
      const L = this.L, r = this.r;
      // decide the wanted mode every 0.25 s
      if (t >= this.decideT) {
        this.decideT = t + 0.25;
        let w = 'cruise';
        if (L.rand) w = r() < 0.4 ? 'glide' : r() < 0.5 ? 'attack' : 'cruise';
        else {
          const gr = Math.max(info.grade, info.ahead * 0.6);
          if (L.tuck && info.grade < -0.02 && B.v > 4.5 && r() < L.tuck + 0.5) w = 'glide';
          else if (gr > L.attackG && B.wf > (info.last ? 0.02 : L.keepW) && r() < L.attackP) w = 'attack';
          if (L.ease && info.toStop < L.ease && !info.finish) w = info.grade > 0.02 || (t % 1.3) < 0.75 ? 'cruise' : 'glide';
          if (L.push && info.finish && info.toStop < L.push && B.wf > 0.01) w = 'attack';
          if (L.wobble && r() < L.wobble * 0.25) w = w === 'attack' ? 'cruise' : w;
        }
        if (w !== this.want && w !== 'cruise') this.relAt = Math.min(this.relAt, t);
        this.want = w;
      }
      if (C.scheme === 'drag') {
        const lv = this.want === 'attack' ? 1 : this.want === 'cruise' ? 0 : null;
        if (lv == null) { if (C.down) C.release(t); return; }
        const noise = (L.wobble || 0.05) * 30 * Math.sin(t * 1.7 + this.flip);
        if (!C.down) C.press(t, 400);
        C.move(t, 400 - lv * C.R + noise);
        return;
      }
      // STAV: glide = lift; cruise = hold; attack = tap at the ready point (timing noise), lift 0.1 s later
      if (this.want === 'glide') { if (C.down && t >= this.relAt) C.release(t); return; }
      const striding = t < C.strideUntil;
      if (this.want === 'cruise') {
        if (C.down) { this.relAt = 1e9; return; }
        if (!striding || (C.phase - 1) * C.T >= this.err) { C.press(t, 0); this.relAt = 1e9; this.err = gauss(r) * L.sd - 0.01; }
        return;
      }
      if (C.down && t >= this.relAt) C.release(t);
      if (!C.down) {
        if (!striding) { C.press(t, 0); this.relAt = t + 0.12; this.err = gauss(r) * L.sd - 0.01; return; }
        if ((C.phase - 1) * C.T >= this.err && t - C.lastRelease > 0.05) { C.press(t, 0); this.relAt = t + 0.1; this.err = gauss(r) * L.sd - 0.01; }
      }
    }
  }
  BI.SkiBot = SkiBot;

  // ======================================================================== the range
  // sway parameters (mm at 50 m; hr = (pulse - 60) / 120, fat = how empty the reserve is)
  BI.SWAY = {
    prone: { breath: [20, 34], pulse: [5, 22], ou: [1.8, 6, 4], k: 2.2, fast: [1.2, 3, 1.5], hold: [6.6, 2.4], disp: 4.2, transfer: 20 },
    standing: { breath: [30, 46], pulse: [2.5, 10], ou: [15, 34, 10], k: 1.4, fast: [4, 9, 3], hold: [5.0, 1.8], disp: 4.2, transfer: 40 },
  };
  class Range {
    // o: { pos: 'prone'|'standing', hr, wf (reserve 0..1), rng, wind: { mean, gust }, level }
    constructor(o) {
      o = o || {};
      this.pos = o.pos === 'standing' ? 'standing' : 'prone';
      this.prone = this.pos === 'prone'; this.W = BI.SWAY[this.pos];
      this.r = o.rng || Math.random;
      this.t = 0; this.setup = o.setup == null ? (this.prone ? 5.5 : 4.0) : o.setup;
      this.hr = o.hr || 120; this.hrRest = this.prone ? 92 : 102;
      this.fat = 1 - clamp(o.wf == null ? 1 : o.wf, 0, 1);
      this.target = 0; this.shots = []; this.hits = [false, false, false, false, false]; this.done = false; this.doneT = 0;
      this.rHit = this.prone ? BI.TGT.rProne : BI.TGT.rStand;
      // where the barrel points relative to the current target's centre (mm): the aim (moved by the finger) and
      // the sway on top of it
      this.aim = [(this.r() - 0.5) * 120, 150 + this.r() * 60];
      const e0 = this.W.transfer * 1.1;
      this.aimGo = [gauss(this.r) * e0, gauss(this.r) * e0 * 0.7 + (this.prone ? 8 : 20)]; this.transfer = this.setup; this.transferTau = this.setup * 0.3;
      this.ou = [0, 0]; this.trem = [0, 0]; this.breathPh = this.r() * 6.28; this.breathA = 1; this.breathHold = [0, 0];
      this.beatT = this.r() * 0.5; this.beatIv = 60 / this.hr; this.beatDir = 0; this.lastBeat = -1;
      this.pulse = [0, 0];
      this.holding = false; this.holdT = 0; this.breatheT = 0; this.cycle = 0; this.recoil = 0; this.cancels = 0;
      this.wMean = o.wind ? o.wind.mean : 0; this.wGust = o.wind ? o.wind.gust : 0.6; this.wg = 0; this.wind = this.wMean;
      this.view = [0, 0];
      this.events = [];
    }
    get hrn() { return clamp((this.hr - 60) / 120, 0, 1.2); }
    get holdOk() { return this.W.hold[0] - this.W.hold[1] * this.hrn; }
    get ready() { return !this.done && this.t >= this.setup && this.cycle <= 0 && this.breatheT <= 0; }
    // where a bullet fired now would land relative to the aim point, from the wind alone (mm)
    get drift() { return this.wind * BI.TGT.mmPerMs; }
    hold(on) {
      if (on && !this.holding && this.breatheT <= 0 && !this.done) { this.holding = true; this.holdT = 0; this.breathHold = this.breathOffset(); }
      else if (!on) this.holding = false;
    }
    drag(dx, dy) { if (this.holding && this.cycle <= 0) { this.aim[0] += dx; this.aim[1] += dy; } }
    cancel() { if (this.holding) { this.holding = false; this.cancels++; this.breatheT = 0.9; this.events.push({ type: 'cancel', t: this.t }); } }
    breathOffset() {
      const hr = this.hrn, W = this.W, A = (W.breath[0] + W.breath[1] * hr) * this.breathA;
      return [Math.cos(this.breathPh * 0.5) * A * 0.22, -Math.sin(this.breathPh) * A];
    }
    // vx, vy: how fast the finger was moving the aim (mm/s) when it lifted
    fire(vx, vy) {
      if (!this.holding || !this.ready) { this.holding = false; return null; }
      const r = this.r, T = BI.TGT;
      const jerk = [0.05 * (vx || 0), 0.05 * (vy || 0)];
      const snatch = this.holdT < 0.25 ? 7 : 0;
      const dsp = this.W.disp + snatch, ix = this.view[0] + jerk[0] + this.drift + gauss(r) * dsp, iy = this.view[1] + jerk[1] + gauss(r) * dsp;
      const d = Math.hypot(ix, iy);
      const hit = d <= this.rHit + T.tol;
      const shot = { i: this.target, t: this.t, x: ix, y: iy, d, hit, hr: this.hr, hold: this.holdT, wind: this.wind, view: [this.view[0], this.view[1]] };
      this.shots.push(shot); this.hits[this.target] = hit;
      this.events.push({ type: 'shot', shot });
      this.holding = false; this.cycle = 0.55; this.recoil = 1;
      // the shooter swings over to the next target (with some error), or is done
      this.target++;
      if (this.target >= 5) { this.done = true; this.doneT = this.t; }
      else {
        this.aim[0] -= T.spacing;
        const e = this.W.transfer;
        this.aimGo = [gauss(r) * e, gauss(r) * e * 0.8 + (this.prone ? 4 : 10)];
        this.transfer = 0.42; this.transferTau = 0.12;
      }
      return shot;
    }
    step(dt) {
      const r = this.r;
      this.t += dt;
      // the pulse settles on the mat
      this.hr += (this.hrRest - this.hr) * (1 - Math.exp(-dt / (this.holding ? 40 : 30)));
      const hr = this.hrn;
      // wind: mean + gusts (OU, tau 4 s)
      this.wg += -this.wg * dt / 4 + this.wGust * Math.sqrt(2 * dt / 4) * gauss(r);
      this.wind = this.wMean + this.wg;
      // breathing (frozen while the breath is held), the next breath after a forced one
      if (this.breatheT > 0) this.breatheT -= dt;
      if (!this.holding) { this.breathPh += dt * Math.PI * 2 * (10 + 24 * hr) / 60; this.breathA += (1 - this.breathA) * (1 - Math.exp(-dt / 0.6)); }
      else { this.holdT += dt; }
      // heartbeat kicks (mostly up, a little sideways)
      this.beatIv = 60 / this.hr;
      this.beatT += dt;
      if (this.beatT >= this.beatIv) { this.beatT -= this.beatIv; this.lastBeat = this.t; this.beatDir = (r() - 0.5) * 0.7; this.events.push({ type: 'beat', t: this.t }); }
      const W = this.W, pA = (W.pulse[0] + W.pulse[1] * hr) * (1 + this.fat * 0.3);
      const tb = this.beatT / 0.1, pk = tb * Math.exp(1 - tb);
      this.pulse[0] = pA * pk * this.beatDir; this.pulse[1] = -pA * pk;
      // tremor / body sway (OU); grows when the breath is held too long
      const over = Math.max(0, this.holdT - this.holdOk);
      const grow = this.holding ? 1 + 1.4 * over : 1.15;
      const sd = (W.ou[0] + W.ou[1] * hr + W.ou[2] * this.fat) * grow, k = W.k;
      const sdF = (W.fast[0] + W.fast[1] * hr + W.fast[2] * this.fat) * grow, kF = 9;
      for (let i = 0; i < 2; i++) {
        this.ou[i] += -k * this.ou[i] * dt + sd * (i ? 0.8 : 1) * Math.sqrt(2 * k * dt) * gauss(r);
        this.trem[i] += -kF * this.trem[i] * dt + sdF * Math.sqrt(2 * kF * dt) * gauss(r);
      }
      if (this.holding && over > 2.4) { this.cancel(); this.events.push({ type: 'starve', t: this.t }); }
      // recoil and bolt
      if (this.cycle > 0) this.cycle -= dt;
      this.recoil *= Math.exp(-dt * 7);
      if (this.transfer > 0) {
        const k2 = 1 - Math.exp(-dt / this.transferTau);
        this.aim[0] += (this.aimGo[0] - this.aim[0]) * k2; this.aim[1] += (this.aimGo[1] - this.aim[1]) * k2;
        this.transfer -= dt;
      }
      const b = this.holding ? this.breathHold : this.breathOffset();
      if (this.done) { this.view[0] = this.aim[0] + this.ou[0]; this.view[1] = this.aim[1] + this.ou[1] + 30 * Math.min(1, (this.t - this.doneT) * 1.5); return; }
      this.view[0] = this.aim[0] + b[0] + this.ou[0] + this.trem[0] + this.pulse[0];
      this.view[1] = this.aim[1] + b[1] + this.ou[1] + this.trem[1] + this.pulse[1] - this.recoil * (this.prone ? 46 : 70);
    }
  }
  BI.Range = Range;

  // ======================================================================== shooting bots
  const SHOOT_LV = {
    random: { delay: 0.2, pn: 0, gain: 0, vmax: 0, motor: 0, tol: [1e9, 1e9], quiet: 0, wind: 0, jerk: 90, hold: [0.15, 1.4], wait: [0.15, 0.6], rand: true },
    novice: { delay: 0.25, pn: 9, gain: 2.2, vmax: 110, motor: 14, tol: [20, 50], quiet: 0, wind: 0, jerk: 90, hold: [0.6, 2.2], wait: [0.5, 1.2] },
    good: { delay: 0.19, pn: 6, gain: 5, vmax: 190, motor: 7, tol: [12, 32], quiet: 0, wind: 0.45, jerk: 60, hold: [0.9, 4.0], wait: [0.7, 1.5] },
    expert: { delay: 0.13, pn: 1.7, gain: 6.5, vmax: 250, motor: 4, tol: [5.5, 19], quiet: 0.95, wind: 0.92, jerk: 11, hold: [0.9, 4.8], wait: [0.8, 1.6] },
  };
  BI.SHOOT_LV = SHOOT_LV;
  // a blend between two levels (rivals: 0 = novice, 0.5 = good, 1 = expert)
  BI.shootSkill = function (k) {
    k = clamp(k, 0, 1.15);
    const a = k < 0.5 ? SHOOT_LV.novice : SHOOT_LV.good, b = k < 0.5 ? SHOOT_LV.good : SHOOT_LV.expert, f = k < 0.5 ? k / 0.5 : (k - 0.5) / 0.5;
    const o = {};
    for (const key in b) {
      const A = a[key], B = b[key];
      if (Array.isArray(B)) o[key] = B.map((v, i) => A[i] + (v - A[i]) * f);
      else if (typeof B === 'number') o[key] = A + (B - A) * f;
      else o[key] = B;
    }
    return o;
  };
  class ShootBot {
    // S: a level name or a parameter set; speed: 0 (careful) .. 1 (quick)
    constructor(S, rng, speed) {
      this.S = typeof S === 'string' ? SHOOT_LV[S] : S; this.r = rng || Math.random; this.speed = speed == null ? 0.5 : speed;
      this.state = 'wait'; this.until = -1; this.hist = []; this.moves = []; this.vel = [0, 0]; this.holdMax = 0;
    }
    act(dt, R) {
      const S = this.S, r = this.r;
      this.hist.push([R.t, R.view[0], R.view[1]]);
      while (this.hist.length > 2 && this.hist[1][0] < R.t - S.delay) this.hist.shift();
      if (R.done) return;
      if (!R.holding) {
        if (!R.ready) { this.until = -1; return; }
        if (this.until < 0) this.until = R.t + (S.wait[0] + r() * (S.wait[1] - S.wait[0])) * (1.25 - this.speed * 0.5);
        if (R.t >= this.until) { R.hold(true); this.holdMax = S.hold[0] + r() * (S.hold[1] - S.hold[0]); this.vel = [0, 0]; this.until = -1; }
        return;
      }
      // perceive the error (delayed, noisy), add back what my own finger has done since (efference copy), correct;
      // aim off into the wind
      const p = this.hist[0];
      let mx = 0, my = 0;
      for (const m of this.moves) if (m[0] > p[0]) { mx += m[1]; my += m[2]; }
      const aimX = -R.drift * S.wind;
      const ex = p[1] + mx - aimX + gauss(r) * S.pn, ey = p[2] + my + gauss(r) * S.pn;
      let vx = -S.gain * ex + gauss(r) * S.motor * 6, vy = -S.gain * ey + gauss(r) * S.motor * 6;
      const vm = Math.hypot(vx, vy);
      if (vm > S.vmax && vm > 0) { vx *= S.vmax / vm; vy *= S.vmax / vm; }
      if (S.rand) { vx = 0; vy = 0; }
      this.vel[0] += (vx - this.vel[0]) * Math.min(1, dt * 14); this.vel[1] += (vy - this.vel[1]) * Math.min(1, dt * 14);
      R.drag(this.vel[0] * dt, this.vel[1] * dt);
      this.moves.push([R.t, this.vel[0] * dt, this.vel[1] * dt]);
      while (this.moves.length && this.moves[0][0] < R.t - 1) this.moves.shift();
      const tol = (R.prone ? S.tol[0] : S.tol[1]) * (1.15 - this.speed * 0.3);
      const since = R.t - R.lastBeat, quietOk = r() > S.quiet || (since > 0.2 && since < R.beatIv * 0.8);
      const err = Math.hypot(ex, ey);
      const settled = R.holdT > 0.35 - this.speed * 0.1;
      if ((settled && err < tol && quietOk) || R.holdT > this.holdMax) {
        const jx = this.vel[0] + gauss(r) * S.jerk, jy = this.vel[1] + gauss(r) * S.jerk;
        R.fire(jx, jy);
      }
    }
  }
  BI.ShootBot = ShootBot;
  // run a whole stage with a bot (returns the Range when done; dt 1/60)
  BI.botStage = function (o, S, rng, speed) {
    const R = new Range(Object.assign({}, o, { rng }));
    const B = new ShootBot(S, rng, speed);
    const dt = o.dt || 1 / 60;
    while (!R.done && R.t < 240) { B.act(dt, R); R.step(dt); }
    return R;
  };

  // ======================================================================== the field
  // fictional athletes (no real names). ski: CP factor; we: reserve factor; sp/ss: prone/standing skill (0..1);
  // spd: range speed (0 careful .. 1 quick); pace: how they spend themselves; tag: what the TV says about them
  BI.NATS = {
    NOR: [[0.75, 0.08, 0.12], [0.1, 0.18, 0.5], [0.95, 0.95, 0.97]], SWE: [[0.1, 0.32, 0.72], [0.98, 0.82, 0.08], [0.1, 0.32, 0.72]],
    FIN: [[0.95, 0.95, 0.97], [0.12, 0.28, 0.7], [0.12, 0.28, 0.7]], GER: [[0.12, 0.12, 0.14], [0.85, 0.1, 0.1], [0.98, 0.78, 0.1]],
    FRA: [[0.1, 0.2, 0.62], [0.95, 0.95, 0.97], [0.85, 0.12, 0.15]], ITA: [[0.1, 0.32, 0.72], [0.1, 0.55, 0.3], [0.95, 0.95, 0.97]],
    AUT: [[0.85, 0.1, 0.12], [0.95, 0.95, 0.97], [0.85, 0.1, 0.12]], SUI: [[0.85, 0.08, 0.1], [0.95, 0.95, 0.97], [0.85, 0.08, 0.1]],
    CZE: [[0.95, 0.95, 0.97], [0.1, 0.22, 0.6], [0.85, 0.1, 0.12]], SLO: [[0.1, 0.5, 0.3], [0.1, 0.3, 0.7], [0.95, 0.95, 0.97]],
    USA: [[0.08, 0.12, 0.35], [0.85, 0.1, 0.15], [0.95, 0.95, 0.97]], CAN: [[0.85, 0.1, 0.12], [0.95, 0.95, 0.97], [0.12, 0.12, 0.14]],
    EST: [[0.1, 0.4, 0.75], [0.1, 0.1, 0.12], [0.95, 0.95, 0.97]], UKR: [[0.1, 0.35, 0.75], [0.98, 0.85, 0.1], [0.1, 0.35, 0.75]],
    POL: [[0.95, 0.95, 0.97], [0.85, 0.1, 0.15], [0.85, 0.1, 0.15]],
  };
  BI.RIVALS = [
    { id: 'skarholt', name: 'TORMOD SKARHOLT', nat: 'NOR', ski: 1.03, we: 1.05, sp: 0.9, ss: 0.78, spd: 0.75, pace: 'even', tag: 'Favoritten. Rask på ski, kjapp på matta.' },
    { id: 'reiherstall', name: 'FELIX REIHERSTALL', nat: 'GER', ski: 1.0, we: 1.0, sp: 0.97, ss: 0.92, spd: 0.6, pace: 'even', tag: 'Skarpskytter. Bommer nesten aldri.' },
    { id: 'chambrelle', name: 'THÉO CHAMBRELLE', nat: 'FRA', ski: 1.04, we: 1.1, sp: 0.78, ss: 0.62, spd: 0.85, pace: 'fast', tag: 'Rakett i løypa, nervøs på standplass.' },
    { id: 'holmbukt', name: 'SIVERT HOLMBUKT', nat: 'NOR', ski: 1.0, we: 0.95, sp: 0.88, ss: 0.8, spd: 0.55, pace: 'negative', tag: 'Sterk på slutten.' },
    { id: 'lindhammar', name: 'OSKAR LINDHAMMAR', nat: 'SWE', ski: 0.99, we: 1.0, sp: 0.9, ss: 0.7, spd: 0.5, pace: 'even', tag: '' },
    { id: 'kaltenegg', name: 'MORITZ KALTENEGG', nat: 'GER', ski: 0.98, we: 0.95, sp: 0.85, ss: 0.85, spd: 0.4, pace: 'even', tag: '' },
    { id: 'haavikko', name: 'TEEMU HAAVIKKO', nat: 'FIN', ski: 0.97, we: 1.0, sp: 0.95, ss: 0.75, spd: 0.3, pace: 'even', tag: 'Tar seg god tid på matta.' },
    { id: 'zanolla', name: 'DAVIDE ZANOLLA', nat: 'ITA', ski: 0.98, we: 1.0, sp: 0.82, ss: 0.75, spd: 0.6, pace: 'fast', tag: '' },
    { id: 'hochreiter', name: 'SIMON HOCHREITER', nat: 'AUT', ski: 0.97, we: 1.05, sp: 0.8, ss: 0.72, spd: 0.65, pace: 'even', tag: '' },
    { id: 'moreaux', name: 'BASTIEN MOREAUX', nat: 'FRA', ski: 0.99, we: 1.0, sp: 0.86, ss: 0.68, spd: 0.8, pace: 'fast', tag: '' },
    { id: 'gryttdal', name: 'HALVARD GRYTTDAL', nat: 'NOR', ski: 0.96, we: 0.95, sp: 0.93, ss: 0.88, spd: 0.45, pace: 'even', tag: 'Rutinert veteran.' },
    { id: 'balzaretti', name: 'NICO BALZARETTI', nat: 'SUI', ski: 0.95, we: 0.95, sp: 0.88, ss: 0.8, spd: 0.5, pace: 'even', tag: '' },
    { id: 'dvoran', name: 'JAKUB DVOŘAN', nat: 'CZE', ski: 0.96, we: 1.0, sp: 0.76, ss: 0.66, spd: 0.7, pace: 'fast', tag: '' },
    { id: 'potocar', name: 'ŽIGA POTOČAR', nat: 'SLO', ski: 0.95, we: 1.0, sp: 0.84, ss: 0.76, spd: 0.6, pace: 'negative', tag: '' },
    { id: 'tammsalu', name: 'KAAREL TAMMSALU', nat: 'EST', ski: 0.94, we: 0.95, sp: 0.9, ss: 0.82, spd: 0.4, pace: 'even', tag: '' },
    { id: 'ostrom', name: 'VIKTOR ÖSTERLÖV', nat: 'SWE', ski: 0.96, we: 1.0, sp: 0.74, ss: 0.6, spd: 0.75, pace: 'fast', tag: '' },
    { id: 'marshfield', name: 'CODY MARSHFIELD', nat: 'USA', ski: 0.94, we: 1.0, sp: 0.8, ss: 0.7, spd: 0.55, pace: 'even', tag: '' },
    { id: 'brule', name: 'ETHAN BRÛLÉ', nat: 'CAN', ski: 0.93, we: 1.0, sp: 0.82, ss: 0.74, spd: 0.55, pace: 'even', tag: '' },
    { id: 'hnatiuk', name: 'TARAS HNATYSHYN', nat: 'UKR', ski: 0.95, we: 0.95, sp: 0.86, ss: 0.8, spd: 0.5, pace: 'even', tag: '' },
    { id: 'wrzosek', name: 'KACPER WRZOSEK', nat: 'POL', ski: 0.93, we: 0.95, sp: 0.84, ss: 0.72, spd: 0.55, pace: 'negative', tag: '' },
    { id: 'aasheim', name: 'JON ERIK ÅSHEIM', nat: 'NOR', ski: 0.97, we: 1.0, sp: 0.7, ss: 0.55, spd: 0.85, pace: 'fast', tag: 'Ung og vill.' },
    { id: 'pirttinen', name: 'JUHO PIRTTINEN', nat: 'FIN', ski: 0.92, we: 0.95, sp: 0.88, ss: 0.8, spd: 0.4, pace: 'even', tag: '' },
    { id: 'fanzoj', name: 'LUKAS FANZOJ', nat: 'AUT', ski: 0.92, we: 0.95, sp: 0.8, ss: 0.7, spd: 0.5, pace: 'even', tag: '' },
    { id: 'rolandi', name: 'MATTEO ROLANDI', nat: 'ITA', ski: 0.91, we: 0.95, sp: 0.86, ss: 0.74, spd: 0.45, pace: 'even', tag: '' },
    { id: 'voracek', name: 'ONDREJ VORÁČEK', nat: 'CZE', ski: 0.91, we: 1.0, sp: 0.78, ss: 0.66, spd: 0.6, pace: 'fast', tag: '' },
    { id: 'kask', name: 'RASMUS KASK', nat: 'EST', ski: 0.9, we: 0.95, sp: 0.82, ss: 0.7, spd: 0.5, pace: 'even', tag: '' },
    { id: 'aebischer', name: 'REMO AEBISCHER', nat: 'SUI', ski: 0.9, we: 0.95, sp: 0.75, ss: 0.62, spd: 0.6, pace: 'even', tag: '' },
    { id: 'tolliver', name: 'MASON TOLLIVER', nat: 'USA', ski: 0.89, we: 1.0, sp: 0.72, ss: 0.6, spd: 0.65, pace: 'fast', tag: '' },
    { id: 'garneau', name: 'LOUIS GARNEAU-PRÉ', nat: 'CAN', ski: 0.88, we: 0.95, sp: 0.78, ss: 0.62, spd: 0.55, pace: 'even', tag: '' },
  ];
  BI.PLAYER = { id: 'you', name: KAL.t('DU', 'YOU'), nat: 'NOR', ski: 1.0, we: 1.0, player: true };
  BI.LEVELS = { lett: { ski: -0.045, shoot: -0.16, wind: 0.6 }, middels: { ski: 0, shoot: 0, wind: 1 }, vanskelig: { ski: 0.03, shoot: 0.08, wind: 1.2 } };
  BI.BASE_CP = 350; BI.BASE_W = 21000;
  BI.UP = [4.0, 3.0];     // getting up / rifle on the back after the last shot (prone, standing)

  // the rivals' race policy (no controls: effort + technique straight into the same body)
  function rivalEffort(R, B, info) {
    const lapF = R.pace === 'fast' ? [1.03, 0.97, 0.93] : R.pace === 'negative' ? [0.93, 0.95, 1.0] : [0.96, 0.96, 0.97];
    let e = E_CRUISE * lapF[Math.max(0, Math.min(2, info.lap - 1))];
    let tuck = 0;
    if (info.grade > 0.035 && B.wf > (info.lap === 3 ? 0.05 : 0.28)) e = 1.18 + 0.2 * (R.agg || 0.5);
    if (info.grade < -0.02 && B.v > 4.4) { e = 0; tuck = 1; }
    if (info.toStop < 170 && !info.finish) e = info.grade > 0.02 ? 0.85 : 0.6;
    if (info.finish && info.toStop < 600 && B.wf > 0.02) e = 1.32;
    return [e, tuck];
  }

  // ======================================================================== the race
  // legs carry their real length; the visual (game) length depends on the lane for the way in and out
  class Race {
    // o: { seed, level, bib (player), scheme, course, rivals (n, default all) }
    constructor(o) {
      o = o || {};
      this.seed = o.seed || 1; this.level = BI.LEVELS[o.level] ? o.level : 'middels';
      this.C = o.course || BI.makeCourse();
      const C = this.C, rng = G.RNG(this.seed), LV = BI.LEVELS[this.level];
      this.rng = rng;
      this.wind = { mean: +((rng() - 0.5) * 4.6 * LV.wind).toFixed(1), gust: +(0.4 + rng() * 0.6 * LV.wind).toFixed(2) };
      this.windB = { mean: +((rng() - 0.5) * 4.6 * LV.wind).toFixed(1), gust: +(0.4 + rng() * 0.6 * LV.wind).toFixed(2) };
      // real lengths of the race's pieces
      const inReal = 140, outReal = C.range.D * C.sJ - inReal, exitReal = C.range.D * (C.range.len - C.sJ);
      this.LEN = { start: C.start.real, lap: C.lap.real, in: inReal, out: outReal, exit: exitReal, loop: C.loop.real, finish: C.sFinish * C.finish.D };
      // the field: rivals with form, then the player's bib among them
      const n = Math.min(BI.RIVALS.length, o.rivals == null ? BI.RIVALS.length : o.rivals);
      const pool = BI.RIVALS.slice(0, n).map((R, i) => {
        const form = (rng() - 0.5) * 0.04, fs = (rng() - 0.5) * 0.14;
        return Object.assign({}, R, { idx: i, ski: R.ski + LV.ski + form, sp: clamp(R.sp + LV.shoot + fs, 0.05, 1.1), ss: clamp(R.ss + LV.shoot + fs, 0.05, 1.1), agg: rng(), form });
      });
      // start order: a draw with the stronger athletes spread out (seeded groups like the real thing)
      pool.sort((a, b) => (a.ski + a.sp * 0.05 + rng() * 0.05) - (b.ski + b.sp * 0.05 + rng() * 0.05));
      const groups = [[], [], [], []];
      pool.forEach((R, i) => groups[Math.min(3, Math.floor((pool.length - 1 - i) / Math.ceil(pool.length / 4)))].push(R));
      const order = [];
      for (let k = 0; k < Math.ceil(pool.length / 4) + 1; k++) for (const g of groups) if (g[k]) order.push(g[k]);
      const pb = clamp(o.bib || Math.round(order.length * 0.45) + 1, 1, order.length + 1);
      order.splice(pb - 1, 0, Object.assign({}, BI.PLAYER, { ski: 1.0, sp: 0, ss: 0 }));
      this.field = order.map((A, i) => Object.assign(A, { bib: i + 1, start: i * 30 }));
      this.player = this.field[pb - 1];
      this.lanesUsed = [[], []];   // per stage: { lane, t0, t1, who }
      // the rivals' races, simulated up front (deterministic)
      for (const A of this.field) if (!A.player) this.simRival(A, G.RNG(this.seed * 131 + A.bib * 7919));
      this.assignLanes();
      // the player's live state
      const P = this.player;
      P.body = new Body({ CP: BI.BASE_CP, W0: BI.BASE_W, hr0: 96 });
      P.legs = this.baseLegs();
      P.leg = 0; P.sr = 0; P.state = 'pre'; P.misses = [0, 0]; P.shots = [[], []]; P.splits = {}; P.rangeT = [0, 0]; P.lanes = [0, 0];
      P.course = 0; P.loops = 0;
      this.clock = P.start - 10;
      this.events = [];
      this.finished = false;
    }
    baseLegs() {
      const L = this.LEN, legs = [{ kind: 'start', path: 'start', real: L.start }];
      for (let lap = 1; lap <= 3; lap++) {
        legs.push({ kind: 'lap', path: 'lap', real: L.lap, lap });
        if (lap < 3) {
          legs.push({ kind: 'in', path: 'range', real: L.in, stage: lap - 1 });
          legs.push({ kind: 'out', path: 'range', real: L.out, stage: lap - 1 });
          legs.push({ kind: 'exit', path: 'range', real: L.exit, stage: lap - 1 });
        }
      }
      legs.push({ kind: 'finish', path: 'finish', real: L.finish });
      return legs;
    }
    // visual placement of a leg: [path, s0, s1] (lane = the mat for in/out legs)
    legGeom(leg, lane) {
      const C = this.C;
      switch (leg.kind) {
        case 'start': return [C.start, 0, C.start.len];
        case 'lap': return [C.lap, 0, C.lap.len];
        case 'in': return [C.range, 0, C.laneS[lane || 15]];
        case 'out': return [C.range, C.laneS[lane || 15], C.sJ];
        case 'exit': return [C.range, C.sJ, C.range.len];
        case 'loop': return [C.loop, 0, C.loop.len];
        default: return [C.finish, 0, C.sFinish];
      }
    }
    // terrain info for a leg at real distance sr
    legInfo(leg, sr, lane, o) {
      const [path, s0, s1] = this.legGeom(leg, lane);
      const f = clamp(sr / leg.real, 0, 1), s = s0 + (s1 - s0) * f;
      const gpr = Math.max(0.05, (s1 - s0) / leg.real);    // game metres per real metre
      const p = path.at(s, o);
      const ahead = path.at(Math.min(s1, s + 30 * gpr));
      p.ahead = ahead.grade; p.path = path; p.scale = 1 / gpr;
      return p;
    }
    // ---------- rivals ----------
    simRival(A, r) {
      const B = new Body({ CP: BI.BASE_CP * A.ski, W0: BI.BASE_W * (A.we || 1), m: 70 + r() * 10, hr0: 96 });
      const legs = this.baseLegs();
      const tl = []; const splits = {}; const ranges = [];
      let t = A.start, dt = 0.25;
      A.misses = [0, 0]; A.shots = [[], []]; A.rangeT = [0, 0];
      const tech = 0.86 + 0.1 * clamp(A.ski - 0.88, 0, 0.16) / 0.16;
      const sample = (li, sr, mode, extra) => tl.push([t, li, sr, B.v, B.hr, mode, extra || 0]);
      const C = this.C;
      for (let li = 0; li < legs.length; li++) {
        const leg = legs[li];
        if (leg.kind === 'loop') continue;
        let sr = 0, nextS = t;
        const isLast = leg.kind === 'finish' || (leg.kind === 'lap' && leg.lap === 3);
        while (sr < leg.real) {
          const p = this.legInfo(leg, sr);
          const toStop = leg.kind === 'in' ? leg.real - sr : leg.kind === 'lap' && leg.lap < 3 ? leg.real - sr + this.LEN.in : leg.kind === 'finish' ? leg.real - sr : leg.kind === 'lap' && leg.lap === 3 ? leg.real - sr + this.LEN.finish : 1e9;
          const [e, tuck] = rivalEffort(A, B, { grade: p.grade, lap: leg.lap || (li > 6 ? 3 : li > 2 ? 2 : 1), toStop, finish: isLast });
          B.step(dt, p.grade, p.curv, e, tech, tuck, leg.kind === 'in' ? leg.real - sr : null);
          sr += B.v * dt; t += dt;
          if (t >= nextS) { sample(li, Math.min(sr, leg.real), tuck && e === 0 ? 1 : 0); nextS = t + 0.5; }
          if (leg.kind === 'lap' && splits['l' + leg.lap + 'm'] == null && sr >= this.C.splits[(leg.lap - 1) * 2].s * C.lap.D) splits['l' + leg.lap + 'm'] = t - A.start;
          if (leg.kind === 'finish' && sr >= leg.real) splits.fin = t - A.start;
          if (leg.kind === 'in' && B.v < 0.05 && leg.real - sr < 2) sr = leg.real;
        }
        if (leg.kind === 'in') {
          // the range: lie down / stand, five shots with the bot, up again; the pulse falls meanwhile
          const st = leg.stage, prone = st === 0;
          const t0 = t;
          const R = new Range({ pos: prone ? 'prone' : 'standing', hr: B.hr, wf: B.wf, rng: r, wind: st ? this.windB : this.wind });
          const S = BI.shootSkill((prone ? A.sp * 0.9 : A.ss * 0.84));
          const bot = new ShootBot(S, r, A.spd);
          const shots = [];
          while (!R.done && R.t < 200) { bot.act(1 / 30, R); R.step(1 / 30); }
          for (const s of R.shots) shots.push({ t: t0 + s.t, hit: s.hit, x: s.x, y: s.y });
          const up = prone ? BI.UP[0] : BI.UP[1];
          const t1 = t0 + R.t + up;
          // the pulse on the mat
          const hrEnd = R.hr;
          ranges.push({ stage: st, t0, t1, shots, hrIn: B.hr, hrOut: hrEnd });
          A.shots[st] = shots; A.misses[st] = shots.filter((s) => !s.hit).length;
          while (t < t1) { B.rest(0.5, prone ? 92 : 102); t += 0.5; sample(li, leg.real, 2); }
          t = t1; B.hr = hrEnd; B.v = 0;
          A.rangeT[st] = t1 - t0;
          // out to the junction, the loops, then out of the range
          const out = legs[li + 1];
          sr = 0;
          while (sr < out.real) { B.step(dt, 0, 0, 0.9, tech, 0, null); sr += B.v * dt; t += dt; if (t >= nextS) { sample(li + 1, Math.min(sr, out.real), 0); nextS = t + 0.5; } }
          for (let k = 0; k < A.misses[st]; k++) {
            sr = 0;
            const lp = this.C.loop;
            while (sr < this.LEN.loop) { const pp = lp.at(sr / lp.D); B.step(dt, 0, pp.curv, 0.95, tech, 0, null); sr += B.v * dt; t += dt; if (t >= nextS) { sample(-1 - k, Math.min(sr, this.LEN.loop), 3, k + 1); nextS = t + 0.5; } }
          }
          li++;   // the out leg is done
          splits['s' + (st + 1)] = t - A.start;
        }
      }
      A.timeline = tl; A.splits = splits; A.ranges = ranges; A.finish = splits.fin; A.total = splits.fin;
      A.legsDef = legs;
    }
    // lanes for the rivals: in order of arrival, the free lane nearest the middle
    assignLanes() {
      for (let st = 0; st < 2; st++) {
        const visits = [];
        for (const A of this.field) if (A.ranges) { const R = A.ranges.find((q) => q.stage === st); if (R) visits.push({ A, R }); }
        visits.sort((a, b) => a.R.t0 - b.R.t0);
        const busy = [];
        for (const v of visits) {
          const lane = this.freeLane(busy, v.R.t0 - 8, v.R.t1 + 3, st, v.A.bib);
          v.R.lane = lane;
          busy.push({ lane, t0: v.R.t0 - 8, t1: v.R.t1 + 3, who: v.A });
        }
        this.lanesUsed[st] = busy;
      }
    }
    freeLane(busy, t0, t1, st, salt) {
      const order = [];
      for (let k = 0; k < BI.LANES; k++) order.push(k);
      const mid = 15.5 + (st ? 1 : 0);
      order.sort((a, b) => Math.abs(a + 1 - mid) - Math.abs(b + 1 - mid) + ((a * 7 + salt) % 3 - (b * 7 + salt) % 3) * 0.01);
      for (const k of order) { const lane = k + 1; if (!busy.some((b) => b.lane === lane && b.t0 < t1 && t0 < b.t1)) return lane; }
      return 15;
    }
    // where a rival is at race time t: { leg, sr, v, hr, mode (0 ski, 1 tuck, 2 range, 3 loop), lane, kind }
    rivalAt(A, t, o) {
      o = o || {};
      const tl = A.timeline;
      if (!tl || t < A.start) { o.state = 'pre'; return o; }
      if (t >= tl[tl.length - 1][0]) { o.state = 'done'; return o; }
      let lo = 0, hi = tl.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tl[m][0] <= t) lo = m; else hi = m; }
      const a = tl[lo], b = tl[hi];
      const f = clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1);
      o.state = 'race';
      o.leg = a[1]; o.mode = a[5]; o.loop = a[6];
      o.sr = a[1] === b[1] ? a[2] + (b[2] - a[2]) * f : a[2];
      o.v = a[3] + (b[3] - a[3]) * f; o.hr = a[4] + (b[4] - a[4]) * f;
      o.t = t;
      return o;
    }
    // ---------- the player ----------
    get P() { return this.player; }
    get legNow() { const P = this.player; return P.legs[P.leg]; }
    // how the clock relates to the game here: real seconds per game second
    get scale() {
      const P = this.player;
      if (P.state !== 'ski') return 1;
      const leg = P.legs[P.leg], [, s0, s1] = this.legGeom(leg, P.lanes[leg.stage || 0]);
      return clamp(leg.real / Math.max(1, s1 - s0), 1, 12);
    }
    // the player's place on the course
    playerGeom(o) {
      const P = this.player, leg = P.legs[P.leg];
      const p = this.legInfo(leg, P.sr, P.lanes[leg.stage || 0], o);
      p.leg = leg;
      return p;
    }
    start() { const P = this.player; P.state = 'ski'; this.clock = P.start; P.t0 = this.clock; this.events.push({ type: 'go' }); }
    // advance the race by dtG game seconds; ctrl = { e, eta, tuck } from SkiCtrl (or null on the mat)
    step(dtG, ctrl) {
      const P = this.player;
      if (P.state === 'pre') { this.clock += dtG; if (this.clock >= P.start) this.start(); return; }
      if (P.state === 'done') { this.clock += dtG; return; }
      if (P.state === 'mat' || P.state === 'up') { this.clock += dtG; this.matStep(dtG); return; }
      // skiing: sub-steps of <= 0.05 real s
      const leg = P.legs[P.leg];
      const sc = this.scale;
      let dtR = dtG * sc;
      const n = Math.max(1, Math.ceil(dtR / 0.05)), h = dtR / n;
      for (let i = 0; i < n; i++) {
        const lg = P.legs[P.leg];
        const p = this.legInfo(lg, P.sr, P.lanes[lg.stage || 0]);
        const stop = lg.kind === 'in' ? lg.real - P.sr : null;
        P.body.step(h, p.grade, p.curv, ctrl ? ctrl.e : 0.9, ctrl ? ctrl.eta : 1, ctrl ? ctrl.tuck : 0, stop);
        P.sr += P.body.v * h;
        this.clock += h;
        this.checkSplits(lg);
        if (lg.kind === 'in' && (P.sr >= lg.real - 0.3 || (P.body.v < 0.05 && lg.real - P.sr < 2.5))) { P.sr = lg.real; this.toMat(); return; }
        if (P.sr >= lg.real) {
          if (lg.kind === 'finish') { this.toFinish(); return; }
          const over = P.sr - lg.real;
          this.nextLeg();
          P.sr = Math.min(over, 2);
        }
      }
      void leg;
    }
    nextLeg() {
      const P = this.player;
      const lg = P.legs[P.leg];
      if (lg.kind === 'out' && P.loopsLeft > 0) {
        // insert the penalty loops after the way out of the range
        const ins = [];
        for (let k = 0; k < P.loopsLeft; k++) ins.push({ kind: 'loop', path: 'loop', real: this.LEN.loop, stage: lg.stage, n: k + 1, of: P.loopsLeft });
        P.legs.splice(P.leg + 1, 0, ...ins);
        P.loopsLeft = 0;
      }
      P.leg++;
      const nl = P.legs[P.leg];
      if (nl.kind === 'in') {
        // pick a lane: the free one nearest the middle while I am there
        const lane = this.freeLane(this.lanesUsed[nl.stage], this.clock, this.clock + 75, nl.stage, 3);
        P.lanes[nl.stage] = lane;
        this.lanesUsed[nl.stage].push({ lane, t0: this.clock, t1: this.clock + 75, who: P });
      }
      if (nl.kind === 'lap') this.events.push({ type: 'lap', lap: nl.lap });
      if (nl.kind === 'loop') this.events.push({ type: 'loop', n: nl.n, of: nl.of });
      if (nl.kind === 'exit') { P.splits['s' + (nl.stage + 1)] = this.clock - P.start; this.splitEvent('s' + (nl.stage + 1)); }
      if (nl.kind === 'in') this.events.push({ type: 'rangeIn', stage: nl.stage, lane: P.lanes[nl.stage] });
    }
    checkSplits(lg) {
      const P = this.player;
      if (lg.kind === 'lap') {
        const id = 'l' + lg.lap + 'm';
        if (P.splits[id] == null && P.sr >= this.C.splits[(lg.lap - 1) * 2].s * this.C.lap.D) { P.splits[id] = this.clock - P.start; this.splitEvent(id); }
      }
    }
    // rank at a split among everyone who has passed it by now (as the TV shows it)
    splitRank(id, t) {
      const P = this.player, mine = P.splits[id];
      const passed = this.field.filter((A) => !A.player && A.splits && A.splits[id] != null && A.start + A.splits[id] <= this.clock);
      const times = passed.map((A) => A.splits[id]);
      if (t == null) t = mine;
      const rank = 1 + times.filter((x) => x < t).length;
      const best = times.length ? Math.min(...times) : null;
      const leader = passed.find((A) => A.splits[id] === best);
      return { rank, of: passed.length + 1, best, behind: best == null ? 0 : t - best, leader: leader || null };
    }
    splitEvent(id) {
      const S = this.C.splits.find((q) => q.id === id);
      const R = this.splitRank(id);
      const P = this.player;
      this.events.push({ type: 'split', id, name: S ? S.name : id, rank: R.rank, of: R.of, behind: R.behind, leader: R.leader, time: P.splits[id], misses: P.misses.slice() });
    }
    toMat() {
      const P = this.player, lg = P.legs[P.leg];
      P.state = 'mat'; P.body.v = 0;
      const st = lg.stage;
      this.range = new Range({ pos: st === 0 ? 'prone' : 'standing', hr: P.body.hr, wf: P.body.wf, rng: G.RNG(this.seed * 977 + st * 13 + 5), wind: st ? this.windB : this.wind });
      this.rangeStage = st; this.rangeT0 = this.clock;
      this.events.push({ type: 'mat', stage: st, lane: P.lanes[st], hr: P.body.hr });
    }
    matStep(dtG) {
      const P = this.player, R = this.range;
      if (P.state === 'mat') {
        R.step(dtG);
        P.body.hr = R.hr;
        if (R.done && R.t - R.doneT > 0.6) {
          P.state = 'up'; this.upT = 0;
          const st = this.rangeStage;
          P.shots[st] = R.shots.map((s) => ({ t: this.rangeT0 + s.t, hit: s.hit, x: s.x, y: s.y }));
          P.misses[st] = R.shots.filter((s) => !s.hit).length;
          P.loopsLeft = P.misses[st];
          this.events.push({ type: 'stageDone', stage: st, misses: P.misses[st] });
        }
      } else {
        this.upT += dtG;
        P.body.rest(dtG, 110);
        if (this.upT >= BI.UP[this.rangeStage]) {
          P.rangeT[this.rangeStage] = this.clock - this.rangeT0;
          P.state = 'ski'; P.sr = 0;
          this.nextLeg();
          this.range = null;
        }
      }
    }
    toFinish() {
      const P = this.player;
      P.state = 'done';
      P.total = this.clock - P.start; P.splits.fin = P.total; P.finish = P.total;
      this.finished = true;
      this.splitEvent('fin');
      this.events.push({ type: 'finish', time: P.total });
    }
    // the final standings (everyone; the rivals' times are known)
    results() {
      const rows = this.field.map((A) => ({ A, time: A.player ? A.total : A.total, misses: A.misses ? A.misses.slice() : [0, 0], bib: A.bib }));
      rows.sort((a, b) => (a.time == null ? 1e9 : a.time) - (b.time == null ? 1e9 : b.time));
      const best = rows[0].time;
      rows.forEach((r, i) => { r.rank = i > 0 && Math.abs(r.time - rows[i - 1].time) < 0.05 ? rows[i - 1].rank : i + 1; r.behind = r.time - best; });
      return rows;
    }
    // standings at a split among those who passed by now
    board(id) {
      const rows = [];
      for (const A of this.field) {
        const t = A.player ? A.splits[id] : A.splits && A.splits[id] != null && A.start + A.splits[id] <= this.clock ? A.splits[id] : null;
        if (t != null) rows.push({ A, time: t, misses: (A.misses || [0, 0]).slice() });
      }
      rows.sort((a, b) => a.time - b.time);
      rows.forEach((r, i) => { r.rank = i + 1; r.behind = r.time - rows[0].time; });
      return rows;
    }
  }
  BI.Race = Race;

  // run a whole player race with bots (tests): ski level, shooting level, scheme. Returns { race, P }
  BI.botRace = function (o) {
    const race = new Race({ seed: o.seed || 7, level: o.level || 'middels', bib: o.bib, course: o.course });
    const r = G.RNG((o.seed || 7) * 17 + 3);
    const ctrl = new SkiCtrl(o.scheme || 'stav');
    const sb = new SkiBot(o.ski || 'good', r);
    const S = typeof o.shoot === 'string' ? SHOOT_LV[o.shoot] : o.shoot || SHOOT_LV.good;
    let shooter = null;
    const dt = 1 / 60;
    let t = 0, guard = 0;
    race.clock = race.player.start;
    race.start();
    const P = race.player;
    let hrIn = [];
    while (!race.finished && guard++ < 60 * 60 * 30) {
      t += dt;
      if (P.state === 'ski') {
        const g = race.playerGeom();
        const lg = g.leg;
        const L = race.LEN;
        const toStop = lg.kind === 'in' ? lg.real - P.sr : lg.kind === 'lap' && lg.lap < 3 ? lg.real - P.sr + L.in : lg.kind === 'finish' ? lg.real - P.sr : lg.kind === 'lap' && lg.lap === 3 ? lg.real - P.sr + L.finish : 1e9;
        const fin = lg.kind === 'finish' || (lg.kind === 'lap' && lg.lap === 3);
        sb.act(t, dt, ctrl, P.body, { grade: g.grade, ahead: g.ahead, toStop, finish: fin, last: fin });
        ctrl.update(t, dt, P.body.v, g.grade);
        race.step(dt, ctrl);
        shooter = null;
      } else if (P.state === 'mat') {
        if (!shooter) { shooter = new ShootBot(S, r, o.speed); hrIn.push(race.range.hr); }
        shooter.act(dt, race.range);
        race.step(dt, null);
      } else race.step(dt, null);
    }
    return { race, P, hrIn, ctrl, game: t };
  };
})();
