'use strict';
/* SLALÅM — pure logic (also runs in node). A floodlit slope seen from behind the skier.
   Hold the left half = carve left, the right half = carve right, both = snowplough (brake).
   Let go = tuck: fastest, but you keep the line you are on. Through every gate (between the two poles);
   a missed gate costs 3 seconds. x = metres across the slope (+ right), z = metres down the slope. */
(function () {
  const G = (window.G = window.G || {});
  const STEP = 1 / 120;
  const GRAV = 9.81, D2R = Math.PI / 180;
  const SL = (G.SLALOM = { N: 24, GATE_W: 5, FENCE: 15.5, PEN: 3, CD_TUCK: 0.0052, CD: 0.0085, MU: 0.05, KC: 0.045, R: 7.5 });

  G.makeSlalomCourse = function (seed) {
    const r = G.RNG(seed || 1);
    const gates = [];
    let z = 28, side = r() < 0.5 ? -1 : 1;
    const ph = r() * 6.28;
    for (let i = 0; i < SL.N; i++) {
      const centre = Math.sin(ph + i * 0.37) * 3.2;
      const off = 3.2 + r() * 3.2 + (i > 6 && i < 16 ? 0.8 : 0);
      gates.push({ i, z, x: G.clamp(centre + side * off, -10.5, 10.5), col: i % 2 });
      z += 15 + r() * 5 + (i > 6 && i < 16 ? 0 : 1.5);
      side = -side;
    }
    const zEnd = z + 26;
    return { gates, zEnd, seed };
  };
  // the slope gets steeper in the middle part
  SL.phi = (z, zEnd) => { const f = z / zEnd; return (16 + 7 * Math.sin(Math.PI * G.clamp((f - 0.15) / 0.65, 0, 1)) - (f > 0.88 ? (f - 0.88) * 40 : 0)) * D2R; };

  class SlalomSim {
    constructor(o) {
      o = o || {};
      this.course = o.course || G.makeSlalomCourse(o.seed || 1);
      this.t = 0; this.acc = 0;
      this.phase = 'ready';           // ready -> run -> fin
      this.tStart = 1.6;
      this.x = this.course.gates[0].x * 0.3; this.z = 0; this.th = 0; this.v = 0; this.steer = 0;
      this.L = false; this.R = false;
      this.next = 0; this.missed = 0; this.passed = 0; this.poles = 0; this.fences = 0;
      this.time = null; this.raw = null;
      this.events = [];
      this.tuck = false; this.plow = false;
      this.trace = []; this.traceT = 0;
      this.lastInput = 0; this.auto = false;
      this.autoHelp = o.autoHelp !== false;
    }
    setInput(L, R) {
      if (L !== this.L || R !== this.R) this.lastInput = this.t;
      this.L = !!L; this.R = !!R;
    }
    update(dt) {
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= STEP) { this.acc -= STEP; this.step(STEP); }
    }
    step(dt) {
      this.t += dt;
      if (this.phase === 'ready') {
        if (this.t >= this.tStart) { this.phase = 'run'; this.t0 = this.t; this.v = 3; this.lastInput = this.t; this.events.push({ type: 'go' }); }
        return;
      }
      const C = this.course;
      let L = this.L, R = this.R;
      // holding one side for long cannot park you across the hill: gravity turns the skis back down a bit
      if ((L !== R) && Math.abs(this.th) > 1.0) { this.sideT = (this.sideT || 0) + dt; } else this.sideT = 0;
      const fin = this.phase === 'fin';
      if (fin) { L = R = true; }
      // just bounced off a fence: the skis point back into the course for a moment
      if (this.bounceT > 0) { this.bounceT -= dt; L = R = false; }
      const target = L && R ? 0 : L ? -1 : R ? 1 : 0;
      this.steer += (target - this.steer) * Math.min(1, dt / 0.08);
      this.plow = L && R;
      this.tuck = !L && !R && Math.abs(this.steer) < 0.25;
      const om = this.steer * G.clamp(this.v / SL.R, 0.9, 2.0);
      this.th = G.clamp(this.th + om * dt, -1.45, 1.45);
      if (this.sideT > 2) this.th -= Math.sign(this.th) * Math.min(Math.abs(this.th) - 1.0, dt * 1.2);
      if (this.plow) this.th += (0 - this.th) * Math.min(1, dt * 1.5);
      const phi = SL.phi(this.z, C.zEnd);
      let a = GRAV * Math.sin(phi) * Math.cos(this.th) - SL.MU * GRAV * Math.cos(phi) - (this.tuck ? SL.CD_TUCK : SL.CD) * this.v * this.v - SL.KC * Math.abs(this.steer) * this.v;
      if (Math.abs(this.th) > 1.15) a -= (Math.abs(this.th) - 1.15) * 6;      // skidding across the slope
      if (this.plow) a -= fin ? 6 : 3.4;
      this.v = Math.max(fin ? 0 : this.plow ? 4 : 1.5, this.v + a * dt);
      const z0 = this.z, x0 = this.x;
      this.x += this.v * Math.sin(this.th) * dt;
      this.z += this.v * Math.cos(this.th) * dt;
      // the fences along the sides
      if (Math.abs(this.x) > SL.FENCE) {
        this.x = Math.sign(this.x) * SL.FENCE;
        if (!(this.bounceT > 0)) {
          this.th = -Math.sign(this.x) * 0.35; this.steer = 0; this.bounceT = 0.55;
          this.v *= 0.75; this.fences++;
          this.events.push({ type: 'fence', x: this.x, z: this.z });
        }
      }
      // gates
      if (!fin) {
        while (this.next < C.gates.length && this.z >= C.gates[this.next].z) {
          const g = C.gates[this.next];
          const f = (g.z - z0) / Math.max(1e-6, this.z - z0);
          const xg = x0 + (this.x - x0) * f;
          const d = Math.abs(xg - g.x), hw = SL.GATE_W / 2;
          if (d <= hw) { this.passed++; this.events.push({ type: 'gate', i: g.i, ok: true, d }); }
          else { this.missed++; this.events.push({ type: 'gate', i: g.i, ok: false, d }); }
          if (Math.abs(d - hw) < 0.4) { this.poles++; this.v *= 0.97; this.events.push({ type: 'pole', i: g.i, side: Math.sign(xg - g.x) }); }
          this.next++;
        }
        this.traceT -= dt;
        if (this.traceT <= 0) { this.traceT = 0.1; this.trace.push([+(this.t - this.t0).toFixed(2), +this.x.toFixed(2), +this.z.toFixed(2)]); }
        if (this.z >= C.zEnd) {
          const f = (C.zEnd - z0) / Math.max(1e-6, this.z - z0);
          this.raw = this.t - dt * (1 - f) - this.t0;
          this.time = this.raw + this.missed * SL.PEN;
          this.phase = 'fin';
          this.trace.push([+this.raw.toFixed(2), +this.x.toFixed(2), C.zEnd]);
          this.events.push({ type: 'finish', time: this.time, raw: this.raw, missed: this.missed });
        } else if (this.t - this.t0 > 150) {
          this.raw = 150; this.time = 150 + this.missed * SL.PEN; this.dnf = true; this.phase = 'fin';
          this.events.push({ type: 'finish', time: this.time, raw: this.raw, missed: this.missed });
        }
      }
    }
    static ghostAt(trace, t) {
      if (!trace || !trace.length) return null;
      let lo = 0, hi = trace.length - 1;
      if (t >= trace[hi][0]) return { x: trace[hi][1], z: trace[hi][2] };
      if (t <= trace[0][0]) return { x: trace[0][1], z: trace[0][2] };
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (trace[m][0] <= t) lo = m; else hi = m; }
      const a = trace[lo], b = trace[hi], f = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return { x: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f };
    }
  }
  G.SlalomSim = SlalomSim;

  // ---------- CPU / test bot ----------
  const BOT = [
    { hyst: 0.17, react: 0.21, noise: 0.18, lead: 0.55, plow: 0.0 },
    { hyst: 0.11, react: 0.13, noise: 0.1, lead: 0.7, plow: 0.0 },
    { hyst: 0.06, react: 0.075, noise: 0.04, lead: 0.85, plow: 0.0 },
  ];
  class SlalomBot {
    constructor(sim, level, seed, skill) {
      this.sim = sim;
      const P = Object.assign({}, BOT[G.clamp(level == null ? 1 : level, 0, 2)]);
      const kk = 1 - (skill || 0) * 6;
      P.noise *= kk; P.hyst *= kk;
      this.P = P;
      this.r = G.RNG(seed || 11);
      this.nextThink = 0; this.L = false; this.R = false;
    }
    update(dt) {
      const s = this.sim, P = this.P, C = s.course;
      if (s.phase !== 'run') { s.setInput(false, false); return; }
      this.nextThink -= dt || STEP;
      if (this.nextThink > 0) { s.setInput(this.L, this.R); return; }
      this.nextThink = P.react * (0.6 + this.r() * 0.8);
      const g = C.gates[Math.min(s.next, C.gates.length - 1)];
      const g2 = C.gates[Math.min(s.next + 1, C.gates.length - 1)];
      // aim at the gate, shifted a little towards where the next gate lies (a rounder line)
      let tx = g.x + G.clamp(g2.x - g.x, -4, 4) * 0.12 * P.lead, tz = g.z;
      const dz = tz - s.z;
      if (s.next >= C.gates.length) { tx = 0; tz = C.zEnd + 10; }
      if (dz < 3 && s.next < C.gates.length) { tx = G.lerp(g.x, g2.x, 0.35); tz = g.z + 6; }
      const want = Math.atan2(tx - s.x, Math.max(1.5, tz - s.z)) + this.r.gauss() * P.noise * 0.5;
      const err = want - s.th;
      this.L = err < -P.hyst; this.R = err > P.hyst;
      s.setInput(this.L, this.R);
    }
  }
  G.SlalomBot = SlalomBot;

  G.simSlalom = function (course, level, seed, skill) {
    const s = new SlalomSim({ course });
    const b = new SlalomBot(s, level, seed, skill);
    let n = 0;
    while (s.time == null && n < 120 * 200) { b.update(STEP); s.step(STEP); n++; }
    return { time: s.time, raw: s.raw, missed: s.missed, trace: s.trace, dnf: !!s.dnf };
  };
})();
