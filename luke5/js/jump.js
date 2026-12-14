'use strict';
/* JUMP — the ski-jump simulation. Pure logic (runs in node), fixed 120 Hz step, seeded, deterministic for the same
   inputs. Units: metres, seconds, degrees for angles that the player "feels" (attack angle, pitch).

   Phases: gate -> inrun -> air -> landed -> done   (or air -> fall -> done)
   Intents (called by the control mapper or a bot):
     go()        leave the gate                     tuck(on)    aerodynamic inrun position
     jump()      take-off extension (timing!)        engage(on)  flight control engaged (finger back on the glass)
     lean(v)     -1..1, + = lean forward (lower attack angle)  (glide scheme)
     push(on)    hold = lean forward torque            (pulse scheme)
     land()      landing preparation (telemark)

   Model:
   - inrun: gravity, ice-track friction (incl. the extra normal force in the transition), aero drag by posture,
     a little wind.
   - take-off: release timing vs. the edge gives the pop (perpendicular push, up to POP m/s) and a rotation; early =
     on the table (energy lost, tips up), late = off the edge (no table to push from, tips drop).
   - flight: point mass + pitch. Lift/drag areas from wind-tunnel-like tables of the attack angle, scaled by the
     transition into the V (tr), landing preparation (prep) and ground effect. The air moves (head/tail wind along
     the hill, turbulence, vertical gusts that kick the pitch). Pitch: the jumper's muscles drive the attack angle
     towards the commanded one (limited authority), the air adds a moment: below ~21 deg the ski tips get pushed down
     (divergent: the dive), above ~48 deg the air sits you back (stall).
   - landing: normal speed into the slope + preparation decide telemark / two-footed / hand touch / fall.
   - judges: five style marks from flight steadiness and landing (best and worst dropped), FIS-like points with gate
     and wind compensation. */
(function () {
  const G = (window.G = window.G || {});
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const GRAV = 9.81;
  const STEP = 1 / 120;

  // ---------- aerodynamics (full flight position): lift and drag area (m^2) by attack angle (deg) ----------
  const AA = [-10, 0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 90];
  const CLA = [-0.14, 0.02, 0.13, 0.25, 0.37, 0.5, 0.62, 0.72, 0.8, 0.86, 0.895, 0.91, 0.89, 0.82, 0.5];
  const CDA = [0.22, 0.2, 0.205, 0.22, 0.25, 0.3, 0.37, 0.46, 0.565, 0.68, 0.8, 0.91, 1.06, 1.16, 1.28];
  function tab(T, a) {
    if (a <= AA[0]) return T[0];
    for (let i = 1; i < AA.length; i++) if (a <= AA[i]) { const f = (a - AA[i - 1]) / (AA[i] - AA[i - 1]); return T[i - 1] + (T[i] - T[i - 1]) * f; }
    return T[T.length - 1];
  }
  G.AERO = { AA, CLA, CDA, lift: (a) => tab(CLA, a), drag: (a) => tab(CDA, a) };

  // ---------- constants (G.JP so tools can read them) ----------
  const P = (G.JP = {
    MASS: 68, RHO0: 1.25,
    MU_IN: 0.022, CDA_TUCK: 0.2, CDA_STAND: 0.43, INRUN_WIND: 0.45,
    POP: 2.9,                         // perpendicular take-off speed for a perfect pop (m/s)
    T_OPT: -0.025,                    // best release: 25 ms before the edge
    EARLY_W: 0.28, LATE_W: 0.14,      // take-off quality falls to 0 this far before / after the best moment
    EARLY_WIN: 0.42, LATE_WIN: 0.12,  // releases earlier than this are just "standing up"; later ones are lost
    NEUTRAL: 35, LEAN_RANGE: 15,      // so the finger spans 20..50 deg      // glide scheme: attack angle with the finger still, and +-range of the slide
    PASSIVE: 40,                      // what the body settles to with nobody steering
    KP: 49, KD: 11.2, MMAX: 1100,     // muscle PD on the attack angle (deg/s^2), capped
    A_DIVE: 21, K1: 40, K2: 3.0,      // dive below A_DIVE (deg/s^2 per deg and per deg^2)
    A_SIT: 48, K3: 25, K4: 2.0,       // sitting back above A_SIT
    K0: 4,                            // gentle drift towards PASSIVE in between
    Q0: 450,
    CRASH_DIVE: -3, CRASH_SIT: 76,    // attack angles past which the jumper is gone
    TR_ENGAGED: 4.0, TR_PASSIVE: 1.8, // transition into the V per second
    PREP_RATE: 3.0,
    GE_H: 1.6, GE_L: 0.07, GE_D: 0.03, // ground effect: scale height, extra lift, less drag
    WIND_TILT: 0.62,                  // the wind near the snow follows the terrain partly (a head wind lifts)
    VT: 5.6, V2: 7.0, VH: 8.2,        // landing: telemark / two-footed / hand-touch limits on the normal speed (m/s)
    BAL_D: 0.6,                       // balance scheme: how fast the body drifts away from its balance point (1/s)
    BAL_EQ: 1.5,                      // the balance point sits this much above the record holder's line (deg)
  });

  // ---------- wind: precomputed time series (20 Hz) so the same seed gives the same air ----------
  function makeWind(rng, cond, dur) {
    const n = Math.ceil(dur * 20) + 2, dt = 0.05;
    const mean = new Float32Array(n), turb = new Float32Array(n), vert = new Float32Array(n);
    const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += rng(); return (u - 3) * 1.41; };
    let m = cond.wind, tb = 0, vt = 0;
    const gust = cond.gust;
    for (let i = 0; i < n; i++) {
      // slow drift of the mean (what you watch at the gate), fast turbulence, vertical gusts
      m += (cond.wind - m) * dt / 8 + gauss() * 0.6 * Math.sqrt(2 * dt / 8) * (0.4 + gust);
      tb += -tb * dt / 0.45 + gauss() * 0.28 * gust * Math.sqrt(2 * dt / 0.45);
      vt += -vt * dt / 0.35 + gauss() * 0.32 * gust * Math.sqrt(2 * dt / 0.35);
      mean[i] = m; turb[i] = tb; vert[i] = vt;
    }
    // sensors: a fixed offset per anemometer + their own slow wobble
    const offs = [0, 0, 0, 0, 0].map(() => gauss() * 0.3 * (0.5 + gust));
    const ph = [0, 0, 0, 0, 0].map(() => rng() * 6.28);
    // pitch kicks from gusts: Poisson events (time, size deg/s)
    const kicks = [];
    let t = 0;
    const rate = 0.55 * gust;
    if (rate > 0.01) while (t < dur) { t += -Math.log(1 - rng() * 0.999) / rate; kicks.push([t, (rng() < 0.5 ? -1 : 1) * (18 + rng() * 42) * (0.5 + gust)]); }
    return { n, dt, mean, turb, vert, offs, ph, kicks };
  }
  function wAt(arr, W, t) {
    const f = G.clamp(t / W.dt, 0, W.n - 1.001), i = Math.floor(f), u = f - i;
    return arr[i] + (arr[i + 1] - arr[i]) * u;
  }

  // ---------- the jump ----------
  const PH = { gate: 0, inrun: 1, air: 2, landed: 3, fall: 4, done: 5 };
  G.JPH = PH;

  class Jump {
    // o: { hill, gate, seed, cond: {wind, gust, temp}, scheme: 'glide'|'pulse', jumper: {mass, pop, skill...} }
    constructor(o) {
      o = o || {};
      this.hill = o.hill || G.HILLS.stor;
      this.gate = G.clamp(o.gate == null ? this.hill.refGate : o.gate, 1, this.hill.gates);
      this.seed = o.seed || 1;
      this.scheme = o.scheme || 'glide';
      this.balD = o.balD == null ? null : o.balD;       // balance scheme difficulty (drift rate), null = default
      const c = (this.cond = Object.assign({ wind: 0.3, gust: 0.4, temp: -8 }, o.cond || {}));
      this.rho = P.RHO0 * (273.15 - 8) / (273.15 + c.temp);
      this.mass = (o.jumper && o.jumper.mass) || P.MASS;
      this.popMax = P.POP * ((o.jumper && o.jumper.pop) || 1);
      this.wind = makeWind(G.RNG(this.seed * 7919 + 13), c, 75);
      this.rngJ = G.RNG(this.seed * 104729 + 7);
      this.t = 0; this.acc = 0; this.phaseT = 0;
      this.phase = 'gate';
      this.greenAt = o.greenAt == null ? 1.2 : o.greenAt;   // the start light goes green
      this.window = o.window == null ? 10 : o.window;       // ... and you have this long to go
      // inrun
      this.s = this.hill.gateS(this.gate); this.v = 0; this.tucked = false; this.stoodUp = 0;
      const P0 = this.hill.inrun(this.s);
      this.x = P0.x; this.y = P0.y; this.vx = 0; this.vy = 0;
      // flight
      this.th = -this.hill.def.inrun.alpha;   // ski pitch (deg, + = tips up vs horizontal)
      this.om = 0;                            // pitch rate (deg/s)
      this.alpha = 0; this.cmd = P.PASSIVE; this.leanV = 0; this.pushing = false;
      this.tr = 0; this.prep = 0; this.engaged = false; this.engageT = null;
      this.landT = null; this.reflex = false;
      this.kickI = 0;
      this.airT = 0; this.edgeT = null; this.jumpT = null;
      this.take = null; this.landing = null; this.result = null; this.fallWhy = null;
      // flight statistics (for the judges and the analysis)
      this.st = { flutter: 0, sit: 0, jerk: 0, n: 0, aSum: 0, a2: 0, maxH: 0, trT: null, windSum: 0, windN: 0, minA: 99, maxA: -99, ge: 0 };
      this.events = [];
      this.rec = [];          // replay frames (60 Hz)
      this.recEvery = 2; this.stepN = 0;
      this.outV = 0; this.outL = 0;
      this.free = !!o.free;   // free air: no landing hill (used to design the hills)
    }
    // ---------- intents ----------
    go() {
      if (this.phase !== 'gate') return;
      this.phase = 'inrun'; this.phaseT = 0; this.v = 0.6; this.tucked = true;
      this.goT = this.t;
      this.ev('go');
    }
    tuck(on) { if (this.phase === 'inrun') { if (on && !this.tucked) this.ev('tuck'); this.tucked = !!on; } }
    jump() {
      if (this.jumpT != null) return false;
      if (this.phase === 'inrun') {
        const te = this.timeToEdge();
        if (te > P.EARLY_WIN) { if (this.tucked) { this.tucked = false; this.stoodUp++; this.ev('standup'); } return false; }
        this.takeoff(-te);
        return true;
      }
      if (this.phase === 'air' && this.edgeT != null && this.t - this.edgeT <= P.LATE_WIN && this.airT < P.LATE_WIN + 0.01) {
        this.takeoff(this.t - this.edgeT);
        return true;
      }
      return false;
    }
    engage(on) {
      if (this.phase !== 'air') return;
      if (on && !this.engaged) { this.engaged = true; this.engageT = this.airT; this.ev('engage'); }
    }
    lean(v) { this.leanV = isFinite(v) ? G.clamp(v, -1, 1) : 0; }
    // balance scheme: rotate the body by d degrees (+ = sit back, - = lean forward)
    nudge(d) { if (this.phase !== 'air' || !this.engaged || this.landT != null || !isFinite(d)) return; this.bal = G.clamp((this.bal == null ? this.alpha : this.bal) + d, -15, 85); this.nudges = (this.nudges || 0) + Math.abs(d); }
    push(on) { this.pushing = !!on; if (on) this.engage(true); }
    // kind: 'tele' (telemark: style, but risky when the landing is hard) or 'two' (two-footed: safe, fewer points).
    // A telemark preparation can still be turned into a two-footed one in the first 0.3 s (lift + quick tap).
    land(kind) {
      if (this.phase !== 'air') return;
      kind = kind || 'tele';
      if (this.landT != null) { if (kind === 'two' && this.landKind === 'tele' && this.airT - this.landT < 0.3) { this.landKind = 'two'; this.ev('land2'); } return; }
      this.landT = this.airT; this.landKind = kind; this.ev('land', { kind });
    }
    ev(name, data) { this.events.push({ t: this.t, name, data }); }

    // ---------- helpers ----------
    timeToEdge() { return this.phase === 'inrun' ? (this.v > 0.05 ? this.s / this.v : 99) : 0; }
    hAbove() { return this.free ? 99 : this.y - this.hill.groundY(this.x); }
    // perpendicular height above the slope
    hPerp() { return this.free ? 99 : this.hAbove() * Math.cos(this.hill.slope(Math.max(0, this.x))); }
    timeToTouch() {
      if (this.free) return 99;
      const b = this.hill.slope(Math.max(0, this.x + this.vx * 0.25));
      const closing = -this.vy - this.vx * Math.tan(b);
      return closing > 0.2 ? Math.max(0, this.hAbove()) / closing : 99;
    }
    speedKmh() { return (this.phase === 'inrun' || this.phase === 'gate' ? this.v : Math.hypot(this.vx, this.vy)) * 3.6; }
    windAt(t, x) {
      const W = this.wind, H = this.hill, xs = H.sensors;
      const base = wAt(W.mean, W, t);
      if (!xs) return base;
      // interpolate the sensor offsets along the hill
      let off = 0;
      if (x <= xs[0]) off = W.offs[0];
      else if (x >= xs[4]) off = W.offs[4];
      else for (let i = 1; i < 5; i++) if (x <= xs[i]) { const f = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); off = W.offs[i - 1] + (W.offs[i] - W.offs[i - 1]) * f; break; }
      return base + off;
    }
    // what the anemometer i shows (smoothed like a TV graphic)
    sensor(i, t) {
      const W = this.wind;
      t = t == null ? this.t : t;
      return wAt(W.mean, W, t) + W.offs[i] + 0.15 * Math.sin(t * 0.7 + W.ph[i]);
    }
    meanWind(t) { let s = 0; for (let i = 0; i < 5; i++) s += this.sensor(i, t); return s / 5; }
    greenLeft() { return this.phase === 'gate' ? Math.max(0, this.greenAt + this.window - this.t) : 0; }
    isGreen() { return this.t >= this.greenAt; }

    // ---------- stepping ----------
    update(dt) {
      this.acc += Math.min(dt, 0.25);
      let n = 0;
      while (this.acc >= STEP && n < 40) { this.acc -= STEP; this.step(STEP); n++; }
    }
    step(dt) {
      this.t += dt; this.phaseT += dt; this.stepN++;
      switch (this.phase) {
        case 'gate': if (this.t >= this.greenAt + this.window) { this.ev('autogo'); this.go(); } break;
        case 'inrun': this.stepInrun(dt); break;
        case 'air': this.stepAir(dt); break;
        case 'landed': this.stepOut(dt); break;
        case 'fall': this.stepFall(dt); break;
        default: break;
      }
      if (this.stepN % this.recEvery === 0 && this.phase !== 'done') this.record();
    }
    stepInrun(dt) {
      const H = this.hill, I = H.inrun(this.s), a = I.a;
      const w = this.windAt(this.t, 0) * P.INRUN_WIND;
      const cda = this.tucked ? P.CDA_TUCK : P.CDA_STAND;
      const va = this.v + w;
      const acc = GRAV * Math.sin(a) - P.MU_IN * (GRAV * Math.cos(a) + this.v * this.v * I.k) - 0.5 * this.rho * cda * va * Math.abs(va) / this.mass;
      this.v = Math.max(0.3, this.v + acc * dt);
      this.s -= this.v * dt;
      this.compress = I.k * this.v * this.v / GRAV;   // extra g in the transition (for the camera and the pose)
      if (this.s <= 0) {
        // over the edge without a take-off: airborne with no pop (a late release can still add some)
        this.s = 0;
        const P1 = H.inrun(0);
        this.x = 0; this.y = 0;
        this.vx = Math.cos(P1.a) * this.v; this.vy = -Math.sin(P1.a) * this.v;
        this.edgeT = this.t; this.edgeV = this.v;
        this.toAir();
        this.ev('edge');
      } else {
        const p = H.inrun(this.s);
        this.x = p.x; this.y = p.y;
        this.vx = Math.cos(p.a) * this.v; this.vy = -Math.sin(p.a) * this.v;
        this.th = -p.a * R2D;
      }
    }
    toAir() {
      this.phase = 'air'; this.phaseT = 0; this.airT = 0;
      // gusts only kick once we are flying
      const K = this.wind.kicks;
      while (this.kickI < K.length && K[this.kickI][0] <= this.t) this.kickI++;
      this.th = -this.hill.def.inrun.alpha;
      this.om = 0;
    }
    // take-off with timing error e (s, negative = before the edge)
    takeoff(e) {
      const H = this.hill;
      // quality: quadratic around the best moment, more forgiving early (still on the table) than late (no table)
      const d = e - P.T_OPT;
      const q = G.clamp(d < 0 ? 1 - Math.pow(-d / P.EARLY_W, 2) : 1 - Math.pow(d / P.LATE_W, 2), 0, 1);
      const al = H.def.inrun.alpha * D2R;
      if (this.phase === 'inrun') {
        // pop from where we are on the table; far too early and you stand up into the air brake on the table
        const lost = d < -0.12 ? Math.min(0.04, (-d - 0.12) * 0.15) : 0;
        this.v *= 1 - lost;
        const p = H.inrun(this.s);
        this.x = p.x; this.y = p.y;
        this.vx = Math.cos(p.a) * this.v; this.vy = -Math.sin(p.a) * this.v;
        this.edgeV = this.v;
        this.edgeT = this.t + this.s / Math.max(1, this.v);
        this.toAir();
        this.th = -p.a * R2D;
      }
      // the push is perpendicular to the table; early = more up and tips up, late = tips drop
      const pop = this.popMax * q;
      const nx = Math.sin(al), ny = Math.cos(al);
      this.vx += nx * pop; this.vy += ny * pop;
      // the ankles lift the ski tips straight away (a reflex): the skis start ~10 deg above the new flight path,
      // rotating up; an early pop rotates them further up, a late one lets the tips drop
      const gam = Math.atan2(this.vy, this.vx) * R2D;
      // a clean pop leaves the skis rotating smoothly up into the flight; a mistimed one leaves you wobbling
      this.th = gam + 10;
      this.om = 55 + (d < 0 ? 25 : -25) * Math.min(1, Math.abs(d) / 0.1);
      this.jumpT = this.t;
      this.take = { err: e, d, q, pop, speed: this.edgeV, kmh: this.edgeV * 3.6, label: G.takeLabel(d) };
      this.ev('takeoff', this.take);
    }
    stepAir(dt) {
      const H = this.hill, S = this.st;
      this.airT += dt;
      // a release within LATE_WIN after the edge may still be a (weak) take-off; nothing after that
      // transition into the V: fast once the jumper is steering
      // (the forward rotation into the V comes from the take-off: a weak pop means a slow transition)
      const tq = 0.3 + 0.7 * (this.take ? this.take.q : 0);
      if (this.engaged) this.tr = Math.min(1, this.tr + P.TR_ENGAGED * tq * dt);
      else this.tr = Math.min(1, this.tr + P.TR_PASSIVE * tq * dt);
      if (S.trT == null && this.tr >= 0.9) S.trT = this.airT;
      if (this.landT != null) this.prep = Math.min(1, this.prep + P.PREP_RATE * (this.landKind === 'two' ? 1.6 : 1) * dt);
      // reflex: nobody prepared the landing and the snow is right there (a rushed two-footed landing)
      if (this.landT == null && this.airT > 0.6 && this.timeToTouch() < 0.12) { this.land('two'); this.reflex = true; }
      // the air
      // the wind follows the terrain: a head wind blows up the slope (so it lifts), a tail wind down it
      const wh = this.windAt(this.t, this.x) + wAt(this.wind.turb, this.wind, this.t);
      const wv = wAt(this.wind.vert, this.wind, this.t);
      const wb = (this.free ? 0.6 : H.slope(Math.max(0, this.x))) * P.WIND_TILT;
      const ux = this.vx + wh * Math.cos(wb), uy = this.vy - wh * Math.sin(wb) - wv;
      const V = Math.max(0.1, Math.hypot(ux, uy));
      const gam = Math.atan2(uy, ux) * R2D;
      const a = (this.alpha = this.th - gam);
      const q = 0.5 * this.rho * V * V;
      // ground effect
      const hp = Math.max(0, this.hPerp());
      const ge = this.x > 2 ? Math.exp(-hp / P.GE_H) : 0;
      const fL = (0.6 + 0.4 * this.tr) * (1 - 0.5 * this.prep) * (1 + P.GE_L * ge);
      const fD = (1.24 - 0.24 * this.tr) * (1 + 0.75 * this.prep) * (1 - P.GE_D * ge);
      const L = q * tab(CLA, a) * fL, D = q * tab(CDA, a) * fD;
      const m = this.mass;
      const ax = (-D * ux / V - L * uy / V) / m;
      const ay = (-D * uy / V + L * ux / V) / m - GRAV;
      this.vx += ax * dt; this.vy += ay * dt;
      this.x += this.vx * dt; this.y += this.vy * dt;
      // pitch: what the jumper commands
      let cmd;
      if (this.landT != null) cmd = G.lerp(this.cmd, 36, this.prep);
      else if (!this.engaged) cmd = P.PASSIVE;
      else if (this.scheme === 'pulse') {
        // hold = lean forward (the target keeps going down), release = the air pushes you back
        this.cmdP = this.cmdP == null ? P.NEUTRAL : this.cmdP;
        if (this.pushing) this.cmdP = Math.max(10, this.cmdP - 36 * dt);
        else this.cmdP = Math.min(P.PASSIVE + 4, this.cmdP + 24 * dt);
        cmd = this.cmdP;
      } else if (this.scheme === 'balance') {
        // the body's attitude drifts away from its balance point (which moves along the record holder's line as the
        // flight goes on); the player keeps it there with small rotations of the finger, overdoing it flips you
        if (this.bal == null) this.bal = Math.max(this.alpha, P.NEUTRAL - 4);
        const eq = G.planAt(G.PLAN_EXPERT, G.clamp(this.x / this.hill.K, 0, 1.1)) + P.BAL_EQ;
        this.bal += (this.balD == null ? P.BAL_D : this.balD) * (this.bal - eq) * G.clamp(q / P.Q0, 0.6, 1.6) * this.tr * dt;
        cmd = this.bal;
      } else cmd = P.NEUTRAL - P.LEAN_RANGE * this.leanV;
      if (this.landT == null) this.cmd = cmd;
      const auth = 0.45 + 0.55 * this.tr;
      let mus = G.clamp(P.KP * (cmd - a) - P.KD * this.om, -P.MMAX, P.MMAX) * auth;
      let aero;
      if (a < P.A_DIVE) { const d = Math.min(30, P.A_DIVE - a); aero = -(P.K1 * d + P.K2 * d * d); }
      else if (a > P.A_SIT) { const d = a - P.A_SIT; aero = P.K3 * d + P.K4 * d * d; }
      else aero = -P.K0 * (a - P.PASSIVE);
      // the air only gets real leverage once the skis are out in the V and the body lies over them
      aero *= G.clamp(q / P.Q0, 0.3, 2.2) * (0.15 + 0.85 * this.tr);
      let kick = 0;
      const K = this.wind.kicks;
      while (this.kickI < K.length && K[this.kickI][0] <= this.t) { this.om += K[this.kickI][1]; if (this.bal != null) this.bal += K[this.kickI][1] * 0.06; this.kickI++; this.ev('gust'); }
      const omPrev = this.om;
      this.om += (mus + aero + kick) * dt;
      this.th += this.om * dt;
      // statistics
      if (this.airT > 0.5 && this.landT == null) {
        S.n++; S.aSum += a; S.a2 += a * a;
        if (a < P.A_DIVE) S.flutter += dt;
        if (a > P.A_SIT - 4) S.sit += dt;
        S.jerk += Math.abs(this.om - omPrev) / dt * dt;
        S.minA = Math.min(S.minA, a); S.maxA = Math.max(S.maxA, a);
        S.ge += ge * dt;
      }
      S.windSum += wh; S.windN++;
      S.maxH = Math.max(S.maxH, hp);
      // crashes in the air
      if (a < P.CRASH_DIVE && this.airT > 0.15) return this.crash('dive');
      if (a > P.CRASH_SIT) return this.crash('sit');
      // touchdown
      if (this.x > 0.5 && this.hAbove() <= 0) this.touchdown();
    }
    touchdown() {
      const H = this.hill;
      const b = H.slope(this.x);
      const sb = Math.sin(b), cb = Math.cos(b);
      const vn = -(this.vx * sb + this.vy * cb);         // into the slope
      const vt = this.vx * cb - this.vy * sb;
      // back up to the surface exactly
      this.y = H.groundY(this.x);
      const dist = Math.floor(H.dist(this.x) * 2 + 1e-6) / 2;
      const prepT = this.landT == null ? -1 : this.airT - this.landT;
      const p = this.prep;
      let type;
      const kind = this.landKind || 'none';
      if (this.alpha < 6) type = 'fall';                                   // tips first
      else if (kind === 'tele' && p >= 0.75 && prepT >= 0.22) {
        // a telemark on a hard landing is a gamble: saved on two feet, a hand down, or worse
        type = vn <= P.VT ? 'telemark' : vn <= P.VT + 1.0 ? 'two' : vn <= P.VH ? 'hand' : 'fall';
      } else if (kind === 'two' && p >= 0.3) type = vn <= P.V2 + 0.6 ? 'two' : vn <= P.VH + 0.8 ? 'hand' : 'fall';
      else if (p >= 0.45 && vn <= P.V2) type = 'two';
      else if (p >= 0.15 && vn <= P.VH) type = 'hand';
      else if (p < 0.15 && vn <= 3.2) type = 'two';
      else type = 'fall';
      const L = (this.landing = { type, kind, vn, vt, prepT, prep: p, dist, x: this.x, b: b * R2D, reflex: this.reflex, h: vn * vn / (2 * GRAV), airT: this.airT });
      this.distance = dist;
      this.ev('touch', L);
      if (type === 'fall') { this.fallWhy = 'landing'; this.toFall(vt, vn); return; }
      this.phase = 'landed'; this.phaseT = 0;
      this.outL = H.dist(this.x); this.outV = vt;
      this.comp = Math.min(1, vn / P.V2);
    }
    crash(why) {
      this.fallWhy = why;
      this.ev('crash', { why });
      // the body tumbles on: keep flying ballistically (lots of drag) until it hits the snow; distance = first contact
      this.phase = 'fall'; this.phaseT = 0; this.fallAir = true;
    }
    toFall(vt, vn) {
      this.phase = 'fall'; this.phaseT = 0; this.fallAir = false;
      this.outL = this.hill.dist(this.x); this.outV = vt;
      this.ev('fall', { vn });
    }
    stepFall(dt) {
      const H = this.hill;
      if (this.fallAir) {
        const V = Math.hypot(this.vx, this.vy);
        const k = 0.5 * this.rho * 0.6 * V / this.mass;
        this.vx -= k * this.vx * dt; this.vy -= (k * this.vy + GRAV) * dt;
        this.x += this.vx * dt; this.y += this.vy * dt;
        this.th += (this.fallWhy === 'dive' ? -260 : 200) * dt;
        if (this.x > 0.5 && this.hAbove() <= 0) {
          const b = H.slope(this.x), sb = Math.sin(b), cb = Math.cos(b);
          const vt = this.vx * cb - this.vy * sb;
          this.y = H.groundY(this.x);
          this.distance = Math.floor(H.dist(this.x) * 2 + 1e-6) / 2;
          this.landing = { type: 'fall', vn: -(this.vx * sb + this.vy * cb), vt, prepT: -1, prep: this.prep, dist: this.distance, x: this.x, b: b * R2D, airT: this.airT };
          this.ev('touch', this.landing);
          this.fallAir = false;
          this.outL = H.dist(this.x); this.outV = vt * 0.8;
        }
        return;
      }
      // sliding on the snow (the renderer runs the rag doll; this is where the body ends up)
      this.slide(dt, 0.35, 1.4);
      if (this.outV <= 0.4 || this.phaseT > 14) this.finish();
    }
    stepOut(dt) {
      this.slide(dt, P.MU_IN * 2.2, this.outL > this.hill.L.lTr ? 2.2 : 0);
      if (this.outV <= 0.4 || this.phaseT > 14) this.finish();
    }
    // 1-D ride along the landing profile (after touchdown)
    slide(dt, mu, brake) {
      const H = this.hill;
      const x = H.xAt(this.outL), b = H.slope(x);
      const acc = GRAV * Math.sin(b) - mu * GRAV * Math.cos(b) - 0.5 * this.rho * 0.5 * this.outV * this.outV / this.mass - brake;
      this.outV = Math.max(0, this.outV + acc * dt);
      this.outL += this.outV * dt;
      this.x = H.xAt(this.outL); this.y = H.groundY(this.x);
      const bb = H.slope(this.x);
      this.vx = Math.cos(bb) * this.outV; this.vy = -Math.sin(bb) * this.outV;
    }
    finish() {
      if (this.phase === 'done') return;
      this.phase = 'done'; this.phaseT = 0;
      this.result = G.scoreJump(this);
      this.ev('done', this.result);
      this.record();
    }
    // a replay frame: t, phase, x, y, th, tr, prep, alpha, v(km/h), lean/cmd, landing pose code
    record() {
      const lt = this.landing ? (this.landing.type === 'telemark' ? 1 : this.landing.type === 'two' ? 2 : this.landing.type === 'hand' ? 3 : 4) : 0;
      this.rec.push([+this.t.toFixed(4), PH[this.phase], +this.x.toFixed(3), +this.y.toFixed(3), +this.th.toFixed(2), +this.tr.toFixed(3), +this.prep.toFixed(3),
        +this.alpha.toFixed(2), +(this.speedKmh()).toFixed(1), +this.cmd.toFixed(1), lt, this.tucked ? 1 : 0, +(this.vx).toFixed(2), +(this.vy).toFixed(2)]);
    }
    // run to the end with no more input (for CPU jumps and tests)
    runOut(maxT) { const lim = (maxT || 60) / STEP; let i = 0; while (this.phase !== 'done' && i++ < lim) this.step(STEP); return this.result; }
  }
  Jump.STEP = STEP;
  G.Jump = Jump;

  G.takeLabel = function (d) {
    const a = Math.abs(d);
    if (a <= 0.02) return KAL.t('PERFEKT', 'PERFECT');
    if (a <= 0.045) return d < 0 ? KAL.t('LITT TIDLIG', 'A BIT EARLY') : KAL.t('LITT SEINT', 'A BIT LATE');
    if (a <= 0.1) return d < 0 ? KAL.t('TIDLIG', 'EARLY') : KAL.t('SEINT', 'LATE');
    return d < 0 ? KAL.t('ALT FOR TIDLIG', 'WAY TOO EARLY') : KAL.t('ALT FOR SEINT', 'WAY TOO LATE');
  };

  // ---------- hill design: a reference flight in free air (perfect pop, quick transition, attack angle REF_A) ----------
  P.REF_A = 28;
  // q: take-off quality (1 = perfect), a: commanded attack angle, eng: when the jumper engages, onHill: fly over the
  // current design (ground effect, landing prep 0.45 s before touchdown) and report where it lands
  G.refFlight = function (H, o) {
    o = o || {};
    const q = o.q == null ? 1 : o.q, a = o.a == null ? P.REF_A : o.a, eng = o.eng == null ? 0.15 : o.eng;
    const J = new Jump({ hill: H, gate: H.refGate, seed: 1, cond: { wind: 0, gust: 0 }, free: !o.onHill, greenAt: 0 });
    J.go();
    // release so that the quality is q (early side)
    const e = P.T_OPT - P.EARLY_W * Math.sqrt(1 - q);
    while (J.phase === 'inrun') { if (q > 0 && J.timeToEdge() <= -e) J.jump(); J.step(STEP); }
    const xs = [J.x], ys = [J.y];
    while ((o.onHill ? J.phase === 'air' : J.x < H.def.land.target * 1.15) && J.airT < 15) {
      if (!J.engaged && J.airT >= eng) J.engage(true);
      J.lean((P.NEUTRAL - a) / P.LEAN_RANGE);
      if (o.onHill && J.landT == null && J.timeToTouch() < 0.45) J.land();
      J.step(STEP);
      if (J.x > xs[xs.length - 1] + 0.05) { xs.push(J.x); ys.push(J.y); }
    }
    return { x: xs, y: ys, v: J.edgeV, dist: J.distance, J };
  };
  G.designHills = function () {
    for (const id in G.HILLS) {
      const H = G.HILLS[id], L = H.def.land, target = L.target;
      const ref = G.refFlight(H), weak = G.refFlight(H, { q: 0.5, a: P.NEUTRAL, eng: 0.35 });
      // iterate: the real flight (ground effect, landing prep) should land at the target
      let t = target;
      for (let it = 0; it < 5; it++) {
        H.design(ref, weak, t);
        const d = G.refFlight(H, { onHill: true }).dist;
        if (d == null || Math.abs(d - target) < 0.6) break;
        t = G.clamp(t + (target - d) * 0.9, target * 0.85, target * 1.1);
      }
    }
  };
  G.designHills();

  // ---------- judges & points ----------
  G.JUDGES = ['A', 'B', 'C', 'D', 'E'];
  G.scoreJump = function (J) {
    const H = J.hill, S = J.st, L = J.landing || { type: 'fall', vn: 9, prepT: -1 };
    const rng = J.rngJ;
    // the "true" deduction the judges see
    let flight = 0;
    const tr = S.trT == null ? 2 : S.trT;
    flight += G.clamp((tr - 0.45) * 1.6, 0, 1.0);                      // slow into the V
    flight += Math.min(1.2, S.flutter * 1.1);                         // ski tips fluttering
    flight += Math.min(0.8, S.sit * 0.35);                            // sitting back in the air
    const n = Math.max(1, S.n), mean = S.aSum / n, sd = Math.sqrt(Math.max(0, S.a2 / n - mean * mean));
    flight += G.clamp((sd - 3.5) * 0.12, 0, 0.8);                     // restless
    if (J.take && J.take.q < 0.5) flight += 0.5;                       // ugly take-off
    let land = 0;
    switch (L.type) {
      case 'telemark': {
        land += G.clamp((L.vn - 3.2) * 0.45, 0, 0.8);                // shaky absorbing
        if (L.prepT > 1.0) land += G.clamp((L.prepT - 1.0) * 0.8, 0, 0.8);   // stiff, set up far too early
        if (L.prepT < 0.3) land += 0.4;                               // late, rushed telemark
        break;
      }
      case 'two': land += 2.0 + G.clamp((L.vn - 4.5) * 0.3, 0, 0.8) + (L.reflex ? 0.5 : 0); break;
      case 'hand': land += 5.5; break;
      default: land += 8.5; flight += 0.5; break;
    }
    const ded = flight + land;
    const marks = G.JUDGES.map((id, i) => {
      const bias = (i - 2) * 0.12;
      let m = 20 - ded + bias + (rng() - 0.5) * 0.9;
      if (L.type === 'fall') m = Math.min(m, 10);
      return G.clamp(Math.round(m * 2) / 2, 0, 20);
    });
    const sorted = marks.map((m, i) => [m, i]).sort((a, b) => a[0] - b[0]);
    const drop = [sorted[0][1], sorted[4][1]];
    const style = marks.reduce((s, m, i) => s + (drop.indexOf(i) < 0 ? m : 0), 0);
    const d = J.distance == null ? 0 : J.distance;
    const distPts = H.distPoints(d);
    const gateComp = (H.refGate - J.gate) * H.def.gatePts;
    const wAvg = S.windN ? S.windSum / S.windN : J.meanWind();
    const windComp = wAvg > 0 ? -wAvg * H.def.windHead : -wAvg * H.def.windTail;
    const total = Math.max(0, distPts + style + gateComp + windComp);
    return {
      dist: d, distPts: +distPts.toFixed(1), marks, drop, style, gate: J.gate, gateComp: +gateComp.toFixed(1), wind: +wAvg.toFixed(2), windComp: +windComp.toFixed(1),
      total: +total.toFixed(1), landing: L.type, fall: L.type === 'fall', flightDed: +flight.toFixed(2), landDed: +land.toFixed(2),
      take: J.take, speed: J.edgeV ? +(J.edgeV * 3.6).toFixed(1) : 0, maxH: +S.maxH.toFixed(1), why: J.fallWhy,
    };
  };
})();
