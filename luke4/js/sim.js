'use strict';
/* Driving simulation (pure logic, runs in node too): the car (engine, gearbox, grip on snow), traffic,
   collisions, the clock with checkpoints, the fork, and bots. Units: metres, seconds, m/s. */
(function () {
  const G = (window.G = window.G || {});
  const SEG = G.SEG, F = G.SF;
  const GRAV = 9.81;
  const DEEP = 2.2;            // m: two players' cars this far inside each other are told apart by seat (stepOthers)
  const K_ENG = 1.8;           // arcade: much more shove than the brochure...
  const DRAG_K = 1.7;          // ...and more air to push, so top speeds stay believable
  const MU_LONG = 1.05;        // studded winter tyres on packed snow, very generously
  const PUSH = 0.78;           // share of the real centrifugal pull that pushes you out of a bend
  const RESP = 5.2;            // how quickly the tyres follow the steering (1/s)
  const DRIFT = 0.42;          // a bend keeps pulling the car's line outwards: the steering must hold it (s)
  const SURF_GRIP = [1.08, 0.98, 0.93];   // wet asphalt, slush, packed snow
  // Catch-up («strikk») in a race on several devices (only there: this.others). A car behind the leader has less air
  // to push, as if the slipstream reached all the way back (back: the share of the drag taken off), and an extra push
  // on the throttle (push m/s²), both in full at full metres or more behind and less the closer it gets. The leader
  // pushes a little more air (lead) and has a little less pull (hold m/s²), in full leadFull metres or more ahead of
  // the next one. So behind: a higher top speed and more pull; in front a little less. The electric car's speed
  // limiter moves up with it (a little more than a car without one gains: it is the slowest on a straight), and the
  // push stops at a limiter. Driving alone is untouched.
  const CU = { back: 0.35, push: 2.0, full: 150, lead: 0.06, hold: 0.2, leadFull: 100 };
  G.DRIVE_CU = CU;            // (an object, so the tools can try other numbers)

  // ---------- traffic types ----------
  G.TRAFFIC = {
    car: { len: 4.6, w: 1.82, big: false },
    estate: { len: 4.9, w: 1.86, big: false },
    suv: { len: 4.8, w: 1.95, big: false },
    van: { len: 5.3, w: 2.0, big: false },
    truck: { len: 16.5, w: 2.55, big: true },
    timber: { len: 18, w: 2.55, big: true },
    bus: { len: 13, w: 2.55, big: true },
    plough: { len: 9.5, w: 3.1, big: true },
  };
  const CAR_COLORS = ['#c9ccd2', '#1d2b4a', '#7a1a1a', '#2e3238', '#e9eaec', '#38506b', '#5b6a3a', '#8c8f94', '#16181c', '#6e2b4c'];

  G.torqueAt = function (spec, rpm) {
    const t = spec.torque;
    if (rpm <= t[0][0]) return t[0][1];
    for (let i = 1; i < t.length; i++) {
      if (rpm <= t[i][0]) { const a = t[i - 1], b = t[i]; return a[1] + (b[1] - a[1]) * (rpm - a[0]) / (b[0] - a[0]); }
    }
    return t[t.length - 1][1];
  };

  // ---------------- one drive: a track, the car, traffic and the clock ----------------
  // opts: { legs: [...ids] | route: 'e6'|'rv3', car: id, gearbox: 'auto'|'manual', mode: 'trip'|'free'|'attract',
  //         seed, startLeg (index), timeLeft, elapsed, z, color }
  G.Drive = class {
    constructor(opts) {
      opts = opts || {};
      this.mode = opts.mode || 'trip';
      this.route = opts.route || 'e6';
      let legs = opts.legs || G.ROUTES.find((r) => r.id === this.route).legs;
      if (this.mode === 'free' && legs.length === 1 && !opts.single) {
        const r = G.ROUTES.find((q) => q.legs.indexOf(legs[0]) >= 0 && (legs[0] === 'oslo' || legs[0] === 'trondheim' || q.legs.indexOf(legs[0]) > 0));
        const nx = r && r.legs[r.legs.indexOf(legs[0]) + 1];
        if (nx) legs = [legs[0], nx];
      }
      this.track = new G.Track(legs);
      this.spec = G.carById(opts.car || 'jerv');
      this.gearbox = this.spec.ev ? 'auto' : (opts.gearbox || 'auto');
      this.rnd = G.RNG(opts.seed || 1234);
      this.input = { steer: 0, brake: 0, up: false, down: false };
      this.events = [];
      this.t = 0;
      const z0 = opts.z != null ? opts.z : (opts.startLeg ? this.track.legStart[opts.startLeg] * SEG : 0) + 12;
      this.p = {
        z: z0, x: 0, v: opts.v || 0, vx: 0, yaw: 0, steer: 0, gear: 1, rpm: this.spec.idle || 0, rpmT: 0, load: 0, shiftT: 0, shiftDir: 0, blipT: 0, cutT: 0,
        spinT: 0, spinDir: 1, off: 0, offroad: false, slide: 0, slip: 0, spinWheels: 0, brake: 0, throttle: 0, rail: 0, lastSteer: 0,
      };
      // start in the right-hand lane of our direction
      this.p.x = this.startX(this.track.seg(this.p.z));
      this.legIdx = this.track.legOf[this.track.seg(this.p.z)];
      this.side = -1;            // fork: -1 = left (E6), +1 = right (RV3)
      this.chosen = false;
      this.traffic = [];
      this.trafficOn = opts.traffic !== false;
      this.timeLeft = opts.timeLeft != null ? opts.timeLeft : this.track.legs[this.legIdx].def.time;
      this.elapsed = opts.elapsed || 0;
      this.legTimes = opts.legTimes ? opts.legTimes.slice() : [];
      this.legT = opts.legT || 0;
      this.state = opts.state || 'count';
      this.count = opts.count != null ? opts.count : 3.2;
      this.hits = 0; this.offT = 0;
      this.placeIdx = -1;
      this.totalTime = this.track.legs.reduce((a, L) => a + L.def.time, 0);
      this.updatePlace(true);
      this.lastSeg = this.track.seg(this.p.z);
      this.passed = 0;
      this.spawnPloughs();
      if (this.trafficOn) for (let k = 0; k < 40; k++) this.spawnTraffic(true);
    }
    startX(i) {
      const T = this.track, tot = T.lanes[i] + T.opp[i];
      return T.laneX(i, tot - 1);
    }
    emit(type, o) { const e = Object.assign({ type }, o || {}); this.events.push(e); return e; }

    // ---- branch geometry (only inside the fork at the end of the first leg) ----
    branchOffset(z) {
      const T = this.track;
      if (T.forkS < 0 || z < T.forkS) return 0;
      if (z >= T.forkEnd) return 0;
      const i = T.seg(z);
      return this.side * T.fork[i];
    }
    // offset that the renderer adds to a segment, given where the camera is
    segOffset(i, camZ) {
      const T = this.track;
      if (T.forkS < 0) return 0;
      const z = i * SEG;
      if (camZ >= T.forkEnd) return 0;
      if (z < T.forkS) return 0;
      if (z < T.forkEnd) return this.side * T.fork[i];
      return this.side * T.fork[T.seg(T.forkEnd - 1)];
    }
    roadInfo(z) {
      const T = this.track, i = T.seg(z);
      return { i, hw: T.halfW[i], flags: T.flags[i], kappa: T.curve[i], surf: T.surf[i] };
    }

    // ---------------- step ----------------
    step(dt) {
      let left = Math.min(dt, 0.1);
      while (left > 1e-6) {
        const h = Math.min(left, 1 / 120);
        this.sub(h);
        left -= h;
      }
    }
    sub(h) {
      this.t += h;
      const p = this.p, T = this.track, S = this.spec;
      if (this.state === 'count') {
        this.count -= h;
        // the engine is blipped during the countdown
        p.load = 0.25 + 0.75 * Math.max(0, Math.sin(this.t * 5.5)) * (this.count < 2.6 ? 1 : 0);
        p.rpmT = (S.idle || 0) + (S.ev ? 0 : p.load * (S.redline * 0.55 - S.idle));
        p.rpm += (p.rpmT - p.rpm) * Math.min(1, h * 9);
        if (this.count <= 0) { this.state = 'run'; this.emit('go'); }
        this.stepTraffic(h);
        return;
      }
      const running = this.state === 'run';
      if (running && this.mode === 'trip') {
        this.timeLeft -= h;
        if (this.timeLeft <= 0) { this.timeLeft = 0; this.state = 'timeup'; this.emit('timeup'); }
      }
      if (running) { this.elapsed += h; this.legT += h; }
      const auto = this.state === 'finish' || this.state === 'timeup' || this.state === 'done';
      let steerIn = auto ? 0 : G.clamp(this.input.steer, -1, 1);
      let brakeIn = auto ? (this.state === 'finish' ? this.finishBrake() : this.state === 'done' ? 1 : 0.35) : G.clamp(this.input.brake, 0, 1);
      let throttle = auto ? 0 : brakeIn > 0.05 ? 0 : 1;
      if (this.state === 'finish') { steerIn = G.clamp((this.startX(T.seg(p.z)) + 0.3 - p.x) * 0.5, -1, 1); }
      // spinning after a crash: no steering, the car slides
      if (p.spinT > 0) { p.spinT -= h; steerIn = 0; throttle = 0.25; brakeIn = Math.max(brakeIn, 0.2); }
      // steering is smoothed so a held finger ramps in (touch is on/off)
      const rate = Math.abs(steerIn) > Math.abs(p.steer) ? 7.5 : 11;
      p.steer += (steerIn - p.steer) * Math.min(1, h * rate);
      p.brake = brakeIn; p.throttle = throttle;

      const i = T.seg(p.z), fl = T.flags[i];
      const kappa = T.curve[i];
      const hw = T.halfW[i];
      let surfG = SURF_GRIP[T.surf[i]] * ((fl & F.TUNNEL) ? 1.04 : 1);
      // ---- powertrain ----
      const cu = this.catchup();
      p.cu = cu;
      const cuK = cu > 0 ? 1 - CU.back * cu : 1 - CU.lead * cu;     // (on the drag)
      const wheelRps = p.v / (2 * Math.PI * S.r);
      let drive = 0;
      p.spinWheels = Math.max(0, p.spinWheels - h * 3);
      if (S.ev) {
        p.gear = 1;
        const omega = Math.max(1, wheelRps * 2 * Math.PI * S.gears[0]);
        let tq = Math.min(S.evTorque, (S.evPowerKW * 1000) / omega);
        const vmax = S.vmax / Math.sqrt(cuK);
        if (p.v > vmax) tq = 0;
        drive = (tq * S.gears[0] / S.r) * 0.92 * K_ENG * throttle;
        p.rpmT = wheelRps * 60 * S.gears[0];
        p.rpm += (p.rpmT - p.rpm) * Math.min(1, h * 20);
        p.load = throttle * (p.v < vmax ? 1 : 0.2) - brakeIn * 0.6;
      } else {
        this.gearLogic(h, wheelRps, throttle, brakeIn);
        const ratio = S.gears[p.gear - 1] * S.final;
        const wheelRpm = wheelRps * 60 * ratio;
        // clutch slip off the line: the engine holds ~3000-4000 rpm until the wheels catch up
        const launch = S.idle + (3600 - S.idle) * throttle;
        let target = Math.max(wheelRpm, p.gear === 1 ? launch : S.idle * 1.05);
        if (p.gear > 1 && wheelRpm < S.idle * 1.05) target = Math.max(target, S.idle * 1.05);
        if (p.spinWheels > 0.05) target += p.spinWheels * 900;
        if (p.blipT > 0) { p.blipT -= h; target += (p.blipT / 0.2) * 1500 * 0; }
        if (p.shiftT > 0) {
          p.shiftT -= h;
          p.rpm += (target - p.rpm) * Math.min(1, h * (p.shiftDir < 0 ? 16 : 22));
        } else p.rpm += (target - p.rpm) * Math.min(1, h * 14);
        p.rpmT = target;
        // rev limiter: fuel cut for a moment
        if (p.rpm >= S.limiter && p.cutT <= 0) { p.cutT = 0.07; this.emit('limiter'); }
        if (p.cutT > 0) p.cutT -= h;
        p.rpm = Math.min(p.rpm, S.limiter + 60);
        const cut = (p.shiftT > 0 && p.shiftDir > 0) || p.cutT > 0;
        const tq = G.torqueAt(S, p.rpm) * throttle * (cut ? 0 : 1);
        drive = (tq * ratio / S.r) * 0.86 * K_ENG;
        p.load = cut ? 0 : throttle > 0 ? 1 : (p.blipT > 0 ? 0.7 : 0);
      }
      // traction limit (driven wheels on snow)
      const tractMax = S.tract * S.kg * GRAV * MU_LONG * surfG * (p.offroad ? 0.7 : 1);
      if (drive > tractMax) { p.spinWheels = Math.min(1, p.spinWheels + h * 8 * (drive / tractMax - 1)); drive = tractMax; }
      // resistances
      const slipK = p.slip > 0 ? 0.55 : 1;
      const dragF = 0.5 * 1.2 * S.cda * DRAG_K * p.v * p.v * slipK * cuK;
      const roll = 0.013 * S.kg * GRAV;
      const brakeF = brakeIn * S.kg * GRAV * 0.95 * S.brake * Math.min(1.1, surfG);
      const grade = T.gradeAt(p.z);
      let acc = (drive - dragF - roll - (p.v > 0.1 ? brakeF : 0)) / S.kg - GRAV * grade * 0.85;
      if (cu && drive > 0) acc += (cu > 0 ? CU.push : CU.hold) * cu * throttle;     // (not past a limiter)
      // ---- lateral: steering vs the bend ----
      const sf = G.clamp(p.v / 22, 0, 1);
      const cmd = p.steer * (3.4 + 7.8 * sf) * S.steer;
      const gripA = GRAV * 0.97 * S.grip * surfG * (p.offroad ? 0.6 : 1);
      const pull = p.v * p.v * kappa * PUSH;
      const need = (cmd - pull * DRIFT - p.vx) * RESP;
      const fy = G.clamp(need, -gripA, gripA);
      // how far past the tyres' limit we are, counting the bend
      const over = Math.max(0, Math.abs(pull) - gripA * 0.92) + Math.max(0, Math.abs(need) - gripA * 2.2) * 0.25;
      p.slide += (G.clamp(over / gripA, 0, 1.5) - p.slide) * Math.min(1, h * 6);
      p.vx += (fy - pull) * h;
      if (p.spinT > 0) p.vx *= 1 - h * 0.6;
      // a sliding car scrubs speed (this is what keeps the bends fair with automatic throttle)
      acc -= p.slide * (2.2 + 2.0 * S.slide) * sf;
      p.v = Math.max(0, p.v + acc * h);
      // ---- edges: snow banks, rails ----
      let x = p.x + p.vx * h;
      const off = Math.abs(x) - hw;
      p.off = off;
      const rails = fl & F.RAILS, divided = fl & F.DIVIDED, street = fl & F.STREET;
      if (fl & F.TUNNEL) {
        const lim = hw + 0.2;
        if (Math.abs(x) > lim) { x = Math.sign(x) * lim; if (Math.abs(p.vx) > 1.2) this.emit('rail', { x: Math.sign(x), v: p.v }); p.vx = -p.vx * 0.25; p.v *= 0.985; p.rail = 0.25; }
      } else if ((rails && (divided || x > 0)) || (divided && x < 0)) {
        const lim = hw + 0.55;
        if (Math.abs(x) > lim) { x = Math.sign(x) * lim; if (Math.abs(p.vx) > 1.2) this.emit('rail', { x: Math.sign(x), v: p.v }); p.vx = -p.vx * 0.3; p.v *= 0.99; p.rail = 0.25; }
      } else if (street) {
        const lim = hw + 1.5;
        if (Math.abs(x) > lim) { x = Math.sign(x) * lim; p.vx = -p.vx * 0.2; p.v *= 0.98; }
      }
      p.rail = Math.max(0, p.rail - h);
      const offroad = Math.abs(x) - hw > 0.35;
      if (offroad !== p.offroad) { p.offroad = offroad; if (offroad) this.emit('offroad'); }
      if (offroad) {
        this.offT += h;
        const depth = Math.abs(x) - hw;
        // the snow bank: it drags, and it leans you back towards the road
        const vcap = 24;
        if (p.v > vcap) p.v -= (7 + depth * 3.2) * h * (p.v / vcap);
        else p.v -= 0.8 * h;
        if (depth > 1.6) p.vx -= Math.sign(x) * (3 + depth) * h;
        const wall = hw + 4.2;
        if (Math.abs(x) > wall) { x = Math.sign(x) * wall; p.vx = -Math.sign(x) * Math.min(Math.abs(p.vx), 2); p.v *= 0.96; this.emit('bank', { v: p.v }); }
      }
      p.x = x;
      // fork: choose a branch at the split, keep x relative to the chosen branch
      const z0 = p.z;
      p.z += p.v * h;
      if (T.forkS >= 0 && !this.chosen) {
        // before the split, the side we are on decides which branch is drawn ahead (with a little hysteresis)
        if (p.x < -0.6 && this.side !== -1) this.setSide(-1);
        else if (p.x > 0.6 && this.side !== 1) this.setSide(1);
        if (z0 < T.forkS && p.z >= T.forkS) {
          this.chosen = true;
          // the crash cushion between the branches
          if (Math.abs(p.x) < 1.0 && this.state === 'run') this.crash(0, 'cushion');
          this.setSide(p.x < 0 ? -1 : 1);
          p.x -= this.side * T.fork[T.seg(T.forkS)];
          this.emit('fork', { route: this.route, side: this.side });
        }
      }
      // visual yaw: drift angle + steering + a tail that steps out
      const yawT = Math.atan2(p.vx, Math.max(8, p.v)) * 1.6 + p.steer * 0.12 * sf + p.slide * Math.sign(-pull || p.steer) * (0.12 + 0.25 * S.slide);
      if (p.spinT > 0) p.yaw = Math.sin(p.spinT * 9) * 0.55 * Math.min(1, p.spinT * 1.5) * p.spinDir;
      else p.yaw += (yawT - p.yaw) * Math.min(1, h * 8);
      // ---- crossing segments: places, checkpoints ----
      const si = T.seg(p.z);
      if (si !== this.lastSeg) { this.lastSeg = si; this.updatePlace(false); }
      this.checkLegs(z0);
      // slipstream behind big vehicles
      this.stepTraffic(h);
      if (this.others) this.stepOthers(h);
      if (this.state === 'finish' && p.v < 0.3) { p.v = 0; this.state = 'done'; this.emit('home'); }
    }

    setSide(s) {
      if (this.side === s) return;
      this.side = s;
      if (this.mode === 'trip' || this.mode === 'attract') {
        const r = s < 0 ? 'e6' : 'rv3';
        if (r !== this.route && this.track.legIds.length > 1) {
          this.route = r;
          this.track.setLegs(G.ROUTES.find((q) => q.id === r).legs);
          this.totalTime = this.track.legs.reduce((a, L) => a + L.def.time, 0);
          // traffic beyond the split belongs to the other branch now
          this.traffic = this.traffic.filter((c) => c.z < this.track.forkS - 20);
        }
      }
    }
    finishBrake() {
      const p = this.p, home = this.mode === 'free' && this.track.checkpoints.length > 1 ? this.track.checkpoints[0] + 80 : this.track.homeZ || (this.track.len - 60);
      const d = home - p.z;
      if (d <= 0.5) return 1;
      const need = (p.v * p.v) / (2 * d);
      return G.clamp(need / 6, 0.05, 1);
    }

    gearLogic(h, wheelRps, throttle, brake) {
      const p = this.p, S = this.spec, N = S.gears.length;
      const rpmIn = (g) => wheelRps * 60 * S.gears[g - 1] * S.final;
      if (this.gearbox === 'manual') {
        if (this.input.up) { this.input.up = false; if (p.gear < N) this.shift(1); else this.emit('deny', { up: true }); }
        if (this.input.down) {
          this.input.down = false;
          if (p.gear > 1 && rpmIn(p.gear - 1) < S.limiter + 150) this.shift(-1);
          else this.emit('deny', { up: false });
        }
        return;
      }
      if (p.shiftT > 0) return;
      const up = S.redline - 180;
      if (p.gear < N && p.rpm >= up && throttle > 0.5 && rpmIn(p.gear + 1) > S.idle * 1.3) this.shift(1);
      else if (p.gear > 1) {
        const lower = rpmIn(p.gear - 1);
        const down = brake > 0.1 ? S.redline * 0.8 : S.redline * 0.5;
        if (lower < down && p.rpm < (brake > 0.1 ? S.redline * 0.62 : S.redline * 0.38)) this.shift(-1);
      }
    }
    shift(d) {
      const p = this.p;
      p.gear += d;
      p.shiftT = d > 0 ? 0.17 : 0.13;
      p.shiftDir = d;
      if (d < 0) p.blipT = 0.2;
      this.emit('shift', { up: d > 0, gear: p.gear });
    }

    updatePlace(first) {
      const T = this.track, z = this.p.z;
      let k = -1;
      for (let j = 0; j < T.places.length; j++) if (T.places[j].z <= z + 1) k = j;
      if (k !== this.placeIdx) {
        this.placeIdx = k;
        if (k >= 0 && !first) this.emit('place', { name: T.places[k].name });
      }
    }
    checkLegs(z0) {
      const T = this.track, z = this.p.z;
      for (let k = 0; k < T.checkpoints.length; k++) {
        const c = T.checkpoints[k];
        if (z0 < c && z >= c) {
          if (this.mode === 'free' && k > 0) continue;
          const last = k === T.checkpoints.length - 1;
          this.legTimes[k] = this.legT;
          this.legT = 0;
          if (last || this.mode === 'free') {
            if (this.state === 'run') { this.state = 'finish'; this.emit('finish', { leg: k, time: this.legTimes[k], total: this.elapsed }); }
            if (this.mode === 'attract') this.emit('attractEnd');
          } else {
            this.legIdx = k + 1;
            const bonus = T.legs[k + 1].def.time;
            if (this.mode === 'trip' && this.state === 'run') this.timeLeft += bonus;
            this.emit('checkpoint', { leg: k, next: k + 1, bonus, time: this.legTimes[k] });
          }
        }
      }
    }
    // the evening clock (minutes after midnight)
    clock() { return G.CLOCK_START + (this.elapsed / this.totalTime) * (24 * 60 - G.CLOCK_START); }
    // real kilometres left to Trondheim, counted down along the legs
    kmLeft() {
      const T = this.track, z = this.p.z;
      let km = 0;
      T.legs.forEach((L, k) => {
        const z0 = T.legStart[k] * SEG, z1 = z0 + L.len;
        const f = G.clamp((z1 - z) / L.len, 0, 1);
        km += L.def.km * f;
      });
      return km;
    }

    crash(rel, why) {
      const p = this.p;
      if (p.spinT > 0) return;
      p.spinT = 1.15;
      p.spinDir = this.rnd() < 0.5 ? -1 : 1;
      p.v = Math.max(0, Math.min(p.v, p.v * 0.5 + rel * 0.1));
      p.vx += p.spinDir * 2.5;
      this.hits++;
      this.emit('crash', { why });
    }

    // ---------------- traffic ----------------
    spawnPloughs() {
      if (this.mode === 'attract') return;
      const T = this.track;
      this.ploughs = [];
      T.legs.forEach((L, k) => {
        if (!L.def.plough) return;
        for (const f of [0.28, 0.66]) {
          const z = T.legStart[k] * SEG + L.len * f;
          this.ploughs.push({ z, done: false });
        }
      });
    }
    spawnTraffic(initial) {
      if (!this.trafficOn) return;
      const T = this.track, p = this.p;
      const legDef = T.legs[T.legOf[T.seg(p.z)]].def;
      const i0 = T.seg(p.z + 400);
      const want = Math.round(10 * (legDef.traffic || 0.6) * (T.lanes[i0] === 1 ? 0.6 : 1));
      const ours = this.traffic.filter((c) => !c.opp).length;
      const opps = this.traffic.filter((c) => c.opp).length;
      const r = this.rnd;
      if (ours < want) {
        const z = initial ? p.z + 80 + r() * 1000 : p.z + 850 + r() * 300;
        if (z < T.len - 200 && !(T.forkS >= 0 && z > T.forkS - 200 && z < T.forkEnd + 60)) {
          const i = T.seg(z);
          if (!(T.flags[i] & F.STREET)) {
            const tot = T.lanes[i] + T.opp[i], first = T.opp[i];
            const lane = first + Math.floor(r() * T.lanes[i]);
            const kinds = ['car', 'car', 'car', 'estate', 'suv', 'van', 'truck', 'truck', 'bus', 'timber'];
            let kind = kinds[Math.floor(r() * kinds.length)];
            if (kind === 'timber' && legDef.road !== 'RV3' && r() < 0.7) kind = 'truck';
            const big = G.TRAFFIC[kind].big;
            const lanesHere = T.lanes[i];
            // keep the right lane for slow and big ones on multi-lane roads
            const ln = big && lanesHere > 1 ? tot - 1 : lane;
            const v = (big ? 68 + r() * 14 : 78 + r() * 26) / 3.6 * (T.flags[i] & F.DIVIDED ? 1.1 : 1);
            if (this.free(z, ln, 45)) this.traffic.push(this.mkCar(kind, z, ln, v, false));
          }
        }
      }
      if (opps < Math.round(want * 0.45)) {
        const z = initial ? p.z + 150 + r() * 950 : p.z + 900 + r() * 250;
        const i = T.seg(Math.min(z, T.len - 10));
        if (T.opp[i] && z < T.len - 100 && !(T.flags[i] & F.STREET)) {
          const kinds = ['car', 'car', 'estate', 'suv', 'van', 'truck'];
          const kind = kinds[Math.floor(r() * kinds.length)];
          if (this.free(z, 0, 60)) this.traffic.push(this.mkCar(kind, z, 0, (75 + r() * 20) / 3.6, true));
        }
      }
      // the snow ploughs: met on the mountain legs, in our lane, slow, with orange lights
      if (this.ploughs) for (const pl of this.ploughs) {
        if (!pl.done && p.z > pl.z - 900 && p.z < pl.z - 300) {
          pl.done = true;
          const i = T.seg(pl.z), tot = T.lanes[i] + T.opp[i];
          this.traffic.push(this.mkCar('plough', pl.z, tot - 1, 46 / 3.6, false));
        }
      }
    }
    mkCar(kind, z, lane, v, opp) {
      const T = this.track, i = T.seg(z), r = this.rnd;
      const ty = G.TRAFFIC[kind];
      return {
        kind, z, lane, v, v0: v, opp, len: ty.len, w: ty.w, big: ty.big, x: T.laneX(i, lane) + (T.opp[i] ? (opp ? -0.6 : ty.big ? 0.9 : 0.65) : 0), braking: 0,
        color: CAR_COLORS[Math.floor(r() * CAR_COLORS.length)], id: (this.carId = (this.carId || 0) + 1), seed: r(), passed: false,
      };
    }
    free(z, lane, gap) {
      // no rolling roadblocks: nobody side by side when they appear
      for (const c of this.traffic) if ((c.lane === lane && Math.abs(c.z - z) < gap) || (!c.opp && Math.abs(c.z - z) < 28)) return false;
      return true;
    }
    stepTraffic(h) {
      const T = this.track, p = this.p;
      this.spawnAcc = (this.spawnAcc || 0) + h;
      if (this.spawnAcc > 0.25) { this.spawnAcc = 0; this.spawnTraffic(false); }
      let slip = 0;
      const list = this.traffic;
      p.hitCool = Math.max(0, (p.hitCool || 0) - h);
      for (let k = list.length - 1; k >= 0; k--) {
        const c = list[k];
        const i = T.seg(c.z);
        // stay in lane (the lane layout changes along the road)
        const tot = T.lanes[i] + T.opp[i];
        if (c.lane >= tot) c.lane = tot - 1;
        if (!c.opp && c.lane < T.opp[i]) c.lane = T.opp[i];
        // on two-lane roads everyone keeps well to their right, so there is room to slip past on the centre line
        const tx = T.laneX(i, c.lane) + (T.opp[i] ? (c.opp ? -0.6 : c.kind === 'plough' ? 1.35 : c.big ? 0.9 : 0.65) : 0);
        c.x += (tx - c.x) * Math.min(1, h * 1.5);
        // keep distance to the one in front; never drive side by side for long (no rolling roadblocks):
        // the one on the left speeds up, the one on the right eases off
        let vT = c.v0;
        if (!c.opp) {
          let beside = false;
          for (const d of list) {
            if (d === c || d.opp) continue;
            if (d.lane === c.lane) {
              const gap = d.z - c.z - (d.len + c.len) / 2;
              if (gap > 0 && gap < 40) vT = Math.min(vT, d.v - (40 - gap) * 0.1);
            } else if (Math.abs(d.z - c.z) < (d.len + c.len) / 2 + 14) beside = d.lane > c.lane ? 1 : -1;
          }
          c.besideT = beside ? (c.besideT || 0) + h : 0;
          if (c.besideT > 1.2) vT += beside > 0 ? 6 : -6;
        }
        c.braking = vT < c.v - 0.5 ? 1 : Math.max(0, c.braking - h * 2);
        c.v += G.clamp(vT - c.v, -6 * h, 2 * h);
        c.v = Math.max(0, c.v);
        c.z += (c.opp ? -1 : 1) * c.v * h;
        if ((c.opp && !T.opp[i]) || T.flags[i] & F.STREET || c.z < p.z - 160 || c.z > p.z + 1400 || c.z > T.len - 20 || c.z < 0) { list.splice(k, 1); continue; }
        // the other branch of the fork is not ours to hit
        if (T.forkS >= 0 && this.chosen && c.z > T.forkS && c.z < T.forkEnd) { list.splice(k, 1); continue; }
        if (!c.opp && !c.passed && c.z < p.z - c.len) { c.passed = true; this.passed++; }
        // collisions with the player
        if (this.state === 'run' || this.state === 'finish') {
          const dz = c.z - p.z, dx = c.x - p.x;
          const lz = (c.len + 4.4) / 2, lx = (c.w + 1.85) / 2;
          if (Math.abs(dz) < lz && Math.abs(dx) < lx && p.spinT <= 0 && p.hitCool <= 0) {
            p.hitCool = 0.35;
            const overlapX = lx - Math.abs(dx);
            const rel = c.opp ? p.v + c.v : p.v - c.v;
            if (c.opp || (overlapX > 0.75 && rel > 5)) {
              this.crash(rel, c.opp ? 'oncoming' : 'rear');
              this.emit('hit', { kind: c.kind, hard: true, x: dx, opp: c.opp });
              if (!c.opp) { c.v = Math.max(c.v, Math.min(c.v + 5, p.v + 6)); c.z = p.z + lz + 7; }
              else { list.splice(k, 1); continue; }
            } else if (!c.opp && Math.abs(dx) < 1.1 && dz > 0) {
              // a nudge from behind: we tuck in behind it at its speed
              p.v = Math.min(p.v, c.v - 1.5);
              p.z = Math.min(p.z, c.z - lz - 0.05);
              this.emit('hit', { kind: c.kind, hard: false, x: dx, bump: true });
            } else {
              // a glancing touch: bounce off sideways and lose a little
              p.vx = -Math.sign(dx || 1) * Math.max(3.5, Math.abs(p.vx));
              p.x -= Math.sign(dx || 1) * Math.min(0.6, overlapX + 0.05);
              p.v *= 0.95;
              this.emit('hit', { kind: c.kind, hard: false, x: dx });
            }
          }
          // slipstream: close behind a big one
          if (!c.opp && c.big && dz > c.len / 2 + 2 && dz < c.len / 2 + 30 && Math.abs(dx) < 1.5 && p.v > 18) slip = 1;
        }
      }
      if (slip && !p.slip) this.emit('slip', { on: true });
      p.slip = slip;
    }

    // how much catch-up (see CU): 0 alone, up to 1 behind the leader, down to -1 in the lead. Measured against the
    // others still racing (not over the line, not silent), along the road (both branches of the fork are as long).
    catchup() {
      const o = this.others;
      if (!o || !o.length || this.state !== 'run') return 0;
      let best = -1e9;
      for (const c of o) if (!c.gone && c.z > best) best = c.z;
      if (best < -1e8) return 0;
      const g = best - this.p.z;
      return g > 0 ? Math.min(1, g / CU.full) : -Math.min(1, -g / CU.leadFull);
    }

    // The other players' cars in a race on several devices (this.others: where this device believes they are now).
    // No crashes between players, only nudges: each device moves its own car out of the way, and the others do the
    // same on theirs. Into someone's tail: their speed less a little; hit from behind: their speed and a little more.
    // Two cars deep inside each other (one came back after a lost link, or the two views differ by a metre) are told
    // apart by seat (this.seat; the lower one is in front), so both devices agree on who is in front: otherwise both
    // could see the other just ahead, put themselves behind it and slow down to it, again and again, to a stop.
    stepOthers(h) {
      const p = this.p, T = this.track;
      p.otherCool = Math.max(0, (p.otherCool || 0) - h);
      if (!(this.state === 'run' || this.state === 'finish') || p.spinT > 0) return;
      const inFork = T.forkS >= 0 && p.z > T.forkS && p.z < T.forkEnd;
      for (const c of this.others) {
        if (c.gone || (inFork && c.side !== this.side)) continue;
        const dz = c.z - p.z, dx = c.x - p.x, lz = 4.4, lx = 1.85;
        if (Math.abs(dz) >= lz || Math.abs(dx) >= lx) continue;
        const overlapX = lx - Math.abs(dx);
        if (Math.abs(dx) < 1.1) {
          const deep = Math.abs(dz) < DEEP && this.seat != null && c.i != null;
          if (deep) {
            // (only the speeds: they slide apart in a second or so, then the ordinary rule takes over)
            if (c.i < this.seat) p.v = Math.min(p.v, Math.max(0, c.v - 1));
            else p.v = Math.max(p.v, c.v + 0.8);
          } else if (dz > 0) { p.v = Math.min(p.v, Math.max(0, c.v - 1)); p.z = Math.min(p.z, c.z - lz); }
          else { p.v = Math.max(p.v, c.v + 0.8); p.z = Math.max(p.z, c.z + lz); }
        } else {
          p.vx = -Math.sign(dx || 1) * Math.max(3, Math.abs(p.vx));
          p.x -= Math.sign(dx || 1) * Math.min(0.5, overlapX + 0.05);
          p.v *= 0.985;
        }
        if (p.otherCool <= 0) { p.otherCool = 0.35; this.emit('hit', { kind: 'player', hard: false, x: dx, bump: dz > 0 }); }
      }
    }

    // ---------------- save / restore ----------------
    snapshot() {
      const p = this.p;
      return {
        v: 1, mode: this.mode, route: this.route, legs: this.track.legIds, car: this.spec.id, gearbox: this.gearbox,
        z: p.z, x: p.x, speed: p.v, gear: p.gear, timeLeft: this.timeLeft, elapsed: this.elapsed, legTimes: this.legTimes, legT: this.legT,
        side: this.side, chosen: this.chosen, hits: this.hits,
      };
    }
    static fromSnapshot(s) {
      const d = new G.Drive({ mode: s.mode, route: s.route, legs: s.legs, car: s.car, gearbox: s.gearbox, z: s.z, timeLeft: s.timeLeft,
        elapsed: s.elapsed, legTimes: s.legTimes, legT: s.legT, state: 'count', count: 3.2 });
      d.side = s.side; d.chosen = s.chosen; d.hits = s.hits || 0;
      d.p.x = s.x; d.p.v = 0;
      return d;
    }
  };

  // ---------------- bots (tests and the title screen) ----------------
  // skill 'good': reads the road, picks the lane with the most free road (or the centre line on two-lane roads),
  // brakes for tight bends and when boxed in. 'lazy': notices traffic late, thinks slowly, steers sloppily and
  // never brakes. Both steer like a finger on glass (left / right / nothing) unless digital is false.
  G.Bot = class {
    constructor(drive, opts) {
      this.d = drive; this.o = Object.assign({ skill: 'good', digital: true, side: null }, opts || {});
      this.acc = 0; this.tx = null; this.think = 0; this.r = G.RNG((opts && opts.seed) || 99); this.wobble = 0;
    }
    update(dt) {
      const d = this.d, p = d.p, T = d.track, S = d.spec, lazy = this.o.skill === 'lazy';
      if (d.state !== 'run') { d.input.steer = 0; d.input.brake = 0; return; }
      const i = T.seg(p.z);
      // in a race, the other players' cars (racing, on our branch) are traffic to get past as well
      let traffic = d.traffic;
      if (d.others && d.others.length) {
        const inFork = T.forkS >= 0 && p.z > T.forkS && p.z < T.forkEnd;
        traffic = traffic.concat(d.others.filter((c) => !c.gone && !(inFork && c.side !== d.side))
          .map((c) => ({ x: c.x, z: c.z, v: c.v, w: 1.85, len: 4.4, opp: false })));
      }
      const tot = T.lanes[i] + T.opp[i], first = T.opp[i];
      const PW = 1.85;
      // clear road ahead along a lateral position x, expressed as metres at our own speed
      const notice = lazy ? 65 : 420;
      const clearAt = (x) => {
        let best = 1e9;
        for (const c of traffic) {
          if (Math.abs(c.x - x) > (c.w + PW) / 2 + 0.2) continue;
          const gap = c.z - p.z - (c.len + 4.4) / 2;
          if (gap < -2 || gap > notice) continue;
          const close = c.opp ? p.v + c.v : Math.max(0.5, p.v - c.v);
          best = Math.min(best, Math.max(0, gap) / close * Math.max(p.v, 10));
        }
        return best;
      };
      // nothing beside us between here and there
      const pathFree = (x0, x1) => {
        const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
        for (const c of traffic) {
          if (c.opp) continue;
          if (Math.abs(c.x - p.x) < (c.w + PW) / 2) continue;      // the one in front of / behind us is not beside us
          if (c.x + (c.w + PW) / 2 < lo || c.x - (c.w + PW) / 2 > hi) continue;
          if (Math.abs(c.z - p.z) < (c.len + 4.4) / 2 + 4) return false;
        }
        return true;
      };
      this.think -= dt;
      if (this.think <= 0 || this.tx == null) {
        this.think = lazy ? 0.3 : 0.06;
        const cands = [];
        let lo = first, hi = tot - 1;
        const atFork = T.forkS >= 0 && !d.chosen && p.z > T.forkS - 900 && p.z < T.forkS;
        if (atFork) {
          // keep to the chosen side of the split: lanes clearly left or right of the centre line
          const want = this.o.side != null ? this.o.side : -1;
          while (lo < hi && (want > 0 ? T.laneX(i, lo) < 1 : T.laneX(i, lo) > -1)) lo++;
          while (hi > lo && (want > 0 ? T.laneX(i, hi) < 1 : T.laneX(i, hi) > -1)) hi--;
          if (want < 0) { lo = first; hi = Math.max(first, Math.min(hi, tot - 1)); while (hi > first && T.laneX(i, hi) > -1) hi--; }
          else { hi = tot - 1; while (lo < hi && T.laneX(i, lo) < 1) lo++; }
        }
        for (let j = lo; j <= hi; j++) cands.push({ x: T.laneX(i, j) + (T.opp[i] ? 0.25 : 0), pen: 0 });
        if (T.opp[i]) cands.push({ x: 0.15, pen: 25 });       // pass on the centre line
        if (T.opp[i] && !lazy) cands.push({ x: T.laneX(i, 0) + 0.2, pen: 70 });   // or properly, in the other lane
        if (this.tx == null) this.tx = cands[cands.length - 1 - (T.opp[i] ? 1 : 0)].x;
        const good = Math.max(110, p.v * 3.6);
        const curClear = clearAt(this.tx);
        const inCands = cands.some((c) => Math.abs(c.x - this.tx) < 0.3);
        if (curClear < good || !inCands || atFork) {
          let best = null, bs = -1e9;
          for (const c of cands) {
            if (!pathFree(p.x, c.x)) continue;
            const sc = Math.min(clearAt(c.x), 1200) - c.pen - Math.abs(c.x - this.tx) * 4;
            if (sc > bs) { bs = sc; best = c; }
          }
          if (best && (bs > curClear + 20 || !inCands)) this.tx = best.x;
        } else if (T.opp[i]) {
          // back to our own lane when it is free again
          const home = T.laneX(i, tot - 1) + 0.25;
          if (Math.abs(this.tx - home) > 0.3 && clearAt(home) > good && pathFree(p.x, home)) this.tx = home;
        }
      }
      // steer towards the target, the bend's pull fed forward
      const k = T.curve[T.seg(p.z + p.v * 0.4)];
      const pull = p.v * p.v * k * 0.78;
      const cmdMax = (3.4 + 7.8 * G.clamp(p.v / 22, 0, 1)) * S.steer;
      let want;
      if (lazy) {
        this.wobble += (this.r() - 0.5) * dt * 2.5; this.wobble *= 1 - dt * 0.6;
        const err = this.tx + this.wobble * 1.5 - p.x;
        want = (Math.abs(err) > 0.9 ? err * 1.3 : 0) + pull * (0.42 + 1 / 5.2) * 0.6;
      } else want = G.clamp((this.tx - p.x) * 2.0, -8, 8) + pull * (0.42 + 1 / 5.2);
      let s = G.clamp((want - p.vx * (lazy ? 0 : 0.2)) / cmdMax, -1, 1);
      if (this.o.digital) {
        this.acc += s;
        const out = this.acc > 0.5 ? 1 : this.acc < -0.5 ? -1 : 0;
        this.acc = G.clamp(this.acc - out, -1.5, 1.5);
        s = out;
      }
      // brake for bends and when the car ahead in our path is too close to steer around
      let brake = 0;
      if (!lazy) {
        const gripA = 9.81 * 0.97 * S.grip * 0.95;
        for (let dz = 10; dz < p.v * 3 + 60; dz += 8) {
          const kk = Math.abs(T.curve[T.seg(p.z + dz)]);
          if (kk < 1e-5) continue;
          const vs = Math.sqrt(gripA / (kk * 0.78));
          if (p.v > vs && (p.v * p.v - vs * vs) / (2 * dz) > 4.5) { brake = 1; break; }
        }
        for (const c of traffic) {
          const lx = (c.w + PW) / 2 + 0.1;
          if (Math.abs(c.x - p.x) > lx) continue;
          const gap = c.z - p.z - (c.len + 4.4) / 2;
          if (gap < 0) continue;
          const close = c.opp ? p.v + c.v : p.v - c.v;
          if (close <= 0) continue;
          const ttc = gap / close;
          // time to get out of the way sideways
          const blocked = Math.abs(this.tx - c.x) < lx;
          const side = blocked ? 2.0 : (lx - Math.abs(c.x - p.x) + 0.2) / 7 + 0.2;
          if (ttc < side && close * close / (2 * Math.max(0.5, gap)) > 4.5) brake = 1;
        }
      }
      d.input.steer = brake && this.o.digital ? 0 : s;
      d.input.brake = brake;
    }
  };
})();
