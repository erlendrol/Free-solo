'use strict';
/* Pinball physics: fixed 480 Hz steps with adaptive micro-steps per ball, capsule/circle collision,
   rotating flippers with moving-surface contacts, active bumpers/slings, sensors and ramp rails.
   No DOM access, so the headless tools can run it in node. */
(function () {
  const G = (window.G = window.G || {});

  const P = {
    g: 540,            // table slope gravity (px/s^2) - a touch floaty, easier to follow
    maxV: 1750,        // speed cap
    drag: 0.06,        // rolling/air loss per second
    microPx: 1.5,      // max ball travel per micro-step
    flipAcc: 560,      // flipper angular acceleration (rad/s^2) on the up-stroke
    flipMaxW: 34,      // ... capped angular speed
    flipW0: 0,         // initial angular speed when the coil fires
    flipFloor: 0,      // (unused) minimum normal speed while in contact
    flipMinV: 800,     // minimum speed when a ball leaves a swinging flipper (no dribbles near the pivot)
    flipRoll: 10,      // drag on a ball rolling along a resting flipper (1/s): wider timing windows
    flipRollMax: 70,   // ... above this speed
    flipDownW: 22,     // return speed
    flipE: 0.5,        // flipper rubber restitution for real impacts
    mu: 0.12,          // tangential friction coefficient
    flipMu: 0.5,       // ... on the flipper rubber while it swings (grip)
    restV: 70,         // below this normal speed contacts do not bounce
    dt: 1 / 480,
    // the whole table runs at this fraction of real time (ball, flippers, kickers, ramps, toys): every shot keeps
    // its geometry and tuning, it just happens 10% slower. Game timers (ball save, modes, display) stay real time.
    timeScale: 0.9,
  };

  function segData(a, b, rad, e, type, id, extra) {
    const s = { ax: a[0], ay: a[1], bx: b[0], by: b[1], dx: b[0] - a[0], dy: b[1] - a[1], rad, e, type, id, active: true };
    s.len2 = s.dx * s.dx + s.dy * s.dy;
    const L = Math.sqrt(s.len2) || 1;
    s.nx = -s.dy / L; s.ny = s.dx / L;
    if (extra) Object.assign(s, extra);
    return s;
  }

  class World {
    constructor(T) {
      this.T = T;
      this.segs = [];
      this.circles = [];
      this.balls = [];
      this.time = 0;
      this.events = [];
      this.onEvent = null;
      this.stats = { crossings: 0, escapes: 0, nan: 0, steps: 0 };
      this.plungerPull = 0;   // 0..1
      this.plungerY = T.plunger.y;
      this.kickbackLit = false;
      this.flipperPower = true; // false when tilted
      this.divert = false;      // bridge diverter -> cathedral lock
      this.build();
    }

    build() {
      const T = this.T;
      for (const w of T.walls) {
        for (let i = 0; i + 1 < w.pts.length; i++) this.segs.push(segData(w.pts[i], w.pts[i + 1], w.rad, w.e, 'wall', w.id));
      }
      for (const p of T.posts) this.circles.push({ x: p.x, y: p.y, r: p.r, e: p.e, type: 'post', id: 'post' });
      for (const b of T.bumpers) this.circles.push({ x: b.x, y: b.y, r: b.r, e: 0.5, type: 'bumper', id: b.id, kick: b.kick, cool: 0, flash: 0 });
      for (const s of T.slings) this.segs.push(segData(s.a, s.b, 1.5, 0.55, 'sling', s.id, { kick: s.kick, cool: 0, flash: 0 }));
      this.drops = T.drops.map((d) => { const s = segData(d.a, d.b, 1.5, 0.25, 'drop', d.id); this.segs.push(s); return s; });
      this.standups = T.standups.map((d) => { const s = segData(d.a, d.b, 1.5, 0.45, 'standup', d.id, { cool: 0, flash: 0 }); this.segs.push(s); return s; });
      for (const g of T.gates) {
        const s = segData(g.a, g.b, 1.5, 0.2, 'gate', g.id);
        // normal pointing to the "passed" side
        let nx = s.nx, ny = s.ny;
        if (nx * g.dir[0] + ny * g.dir[1] < 0) { nx = -nx; ny = -ny; }
        s.gnx = nx; s.gny = ny; s.swing = 0;
        this.segs.push(s);
      }
      this.bumpers = this.circles.filter((c) => c.type === 'bumper');
      this.slings = this.segs.filter((s) => s.type === 'sling');
      this.gates = this.segs.filter((s) => s.type === 'gate');
      this.rollovers = T.rollovers.map((r) => Object.assign({ lit: false, flash: 0 }, r));
      this.triggers = T.triggers.map((t) => Object.assign({}, t));
      this.spins = (T.spinners || [T.spinner]).map((sp) => ({ id: sp.id, angle: 0, w: 0 }));
      this.spin = this.spins[0];
      this.saucer = Object.assign({ ball: null, timer: 0, ignore: 0 }, T.saucer);
      this.flippers = T.flippers.map((f) => {
        const o = Object.assign({ w: 0, dadt: 0, pressed: false }, f);
        if (o.rest == null) o.rest = T.flipRest;
        if (o.up == null) o.up = T.flipUp;
        o.a = o.rest; o.dx = o.side * Math.cos(o.a); o.dy = Math.sin(o.a);
        return o;
      });
      this.rest = T.flipRest; this.up = T.flipUp;
      this.lock = Object.assign({ ball: null, ignore: 0 }, T.lock);
      const C = T.captive;
      this.cap = { s: 0, v: 0, x: C.m[0], y: C.m[1], cool: 0, flash: 0 };
      const S = T.sleighToy;
      this.toy = { x: (S.x0 + S.x1) / 2, y: S.y, v: 0, ph: 0, cool: 0, flash: 0, speed: S.speed, on: true };
      // the reindeer sleigh (carrier): home -> station (when lit) -> carry -> back
      const SL = T.sleigh;
      this.sleighLit = false;
      this.sl = { state: 'home', path: null, s: 0, v: 0, ball: null, x: SL.home[0], y: SL.home[1], z: SL.zHome, dx: -1, dy: 0, t: 0 };
      this.buildRamp();
      this.buildGrid();
    }

    buildRamp() {
      const T = this.T, R = T.ramp, Bq = T.bridge;
      const mk = (pts) => {
        const cum = [0];
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        return { pts, cum, len: cum[cum.length - 1] };
      };
      this.mkPath = mk;
      this.rampIncline = mk(R.incline);
      this.rampWire = mk(R.wire);
      this.rampEntry = segData(R.entry.a, R.entry.b, 0, 0, 'trigger', 'rampEntry', { dir: R.entry.dir });
      this.bridgeIncline = mk(Bq.incline);
      this.bridgeRun = mk(Bq.path);
      this.bridgeEntry = segData(Bq.entry.a, Bq.entry.b, 0, 0, 'trigger', 'bridgeEntry', { dir: Bq.entry.dir });
      this.vukPath = mk(T.vuk.path);
      const Tm = T.tram;
      if (Tm) {
        this.tramIncline = mk(Tm.incline);
        this.tramPath = mk(Tm.path);
        this.tramStationS = this.tramPath.cum[Tm.stationI];
        this.tramHelixEndS = this.tramPath.cum[Tm.helixEndI];
        this.tramEntry = segData(Tm.entry.a, Tm.entry.b, 0, 0, 'trigger', 'tramEntry', { dir: Tm.entry.dir });
        const SL = T.sleigh;
        this.slDeliver = mk(SL.deliver); this.slBack = mk(SL.back); this.slTo = mk(SL.toStation);
      }
    }

    buildGrid() {
      this.cell = 16;
      this.cols = Math.ceil(this.T.W / this.cell) + 1;
      this.rows = Math.ceil((this.T.H + 40) / this.cell) + 1;
      this.grid = Array.from({ length: this.cols * this.rows }, () => ({ s: [], c: [] }));
      const pad = this.T.ballR + 3;
      const add = (x0, y0, x1, y1, list, obj) => {
        const c0 = Math.max(0, Math.floor((x0 - pad) / this.cell)), c1 = Math.min(this.cols - 1, Math.floor((x1 + pad) / this.cell));
        const r0 = Math.max(0, Math.floor((y0 - pad) / this.cell)), r1 = Math.min(this.rows - 1, Math.floor((y1 + pad) / this.cell));
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.grid[r * this.cols + c][list].push(obj);
      };
      for (const s of this.segs) add(Math.min(s.ax, s.bx) - s.rad, Math.min(s.ay, s.by) - s.rad, Math.max(s.ax, s.bx) + s.rad, Math.max(s.ay, s.by) + s.rad, 's', s);
      for (const c of this.circles) add(c.x - c.r, c.y - c.r, c.x + c.r, c.y + c.r, 'c', c);
    }

    cellAt(x, y) {
      const c = Math.floor(x / this.cell), r = Math.floor(y / this.cell);
      if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return null;
      return this.grid[r * this.cols + c];
    }

    emit(type, a, b, c) {
      if (this.onEvent) this.onEvent(type, a, b, c);
    }

    // ---------- balls ----------
    addBall(x, y, vx, vy) {
      const b = { x, y, vx: vx || 0, vy: vy || 0, r: this.T.ballR, mode: 'play', inside: new Set(), id: Math.random(), z: 0, rail: null, age: 0, lastFlip: -1 };
      this.balls.push(b);
      return b;
    }
    removeBall(b) {
      const i = this.balls.indexOf(b);
      if (i >= 0) this.balls.splice(i, 1);
      if (this.saucer.ball === b) this.saucer.ball = null;
      if (this.lock.ball === b) this.lock.ball = null;
      if (this.sl && this.sl.ball === b) { this.sl.ball = null; if (this.sl.state === 'carry') { this.sl.state = 'back'; this.sl.path = this.slBack; this.sl.s = 0; this.sl.rev = false; } }
    }
    serveBall() {
      const P0 = this.T.plunger;
      return this.addBall(P0.x, this.plungerY - this.T.ballR - 1.6, 0, 0);
    }
    inLane(b) {
      const Z = this.T.laneZone;
      return b.mode === 'play' && b.x > Z.x0 && b.x < Z.x1 && b.y > Z.y0;
    }
    ballOnPlunger(b) {
      return this.inLane(b) && b.y > this.plungerY - b.r - 4 && Math.abs(b.vy) < 60;
    }

    nudge(dx, dy) {
      for (const b of this.balls) if (b.mode === 'play' && !this.inLane(b)) { b.vx += dx; b.vy += dy; }
    }

    releasePlunger() {
      const pull = this.plungerPull;
      this.plungerPull = 0;
      let launched = false;
      for (const b of this.balls) {
        if (this.inLane(b) && b.y > this.plungerY - b.r - 6) {
          b.vy = -(300 + pull * 1100) * (0.985 + Math.random() * 0.03);
          b.vx = 0;
          launched = true;
        }
      }
      this.plungerY = this.T.plunger.y;
      if (launched) this.emit('launch', pull);
      return launched;
    }

    // ---------- main step ----------
    step(dt) {
      dt = dt || P.dt;
      this.time += dt;
      this.stats.steps++;
      // plunger tip follows the pull
      this.plungerY = this.T.plunger.y + this.plungerPull * this.T.plunger.travel;
      // flippers
      for (const f of this.flippers) this.stepFlipper(f, dt);
      // cooldowns / visuals
      for (const c of this.bumpers) { if (c.cool > 0) c.cool -= dt; if (c.flash > 0) c.flash -= dt; }
      for (const s of this.slings) { if (s.cool > 0) s.cool -= dt; if (s.flash > 0) s.flash -= dt; }
      for (const s of this.standups) { if (s.cool > 0) s.cool -= dt; if (s.flash > 0) s.flash -= dt; }
      for (const g of this.gates) g.swing *= Math.exp(-dt * 6);
      if (this.saucer.ignore > 0) this.saucer.ignore -= dt;
      if (this.lock.ignore > 0) this.lock.ignore -= dt;
      this.stepCaptive(dt);
      this.stepToy(dt);
      // spinners
      for (const sp of this.spins) {
        if (Math.abs(sp.w) <= 0.01) continue;
        const before = Math.floor(sp.angle / Math.PI);
        sp.angle += sp.w * dt;
        sp.w *= Math.exp(-dt * 1.6);
        if (Math.abs(sp.w) < 2.5) sp.w *= Math.exp(-dt * 6);
        if (Math.floor(sp.angle / Math.PI) !== before) this.emit('spin', sp.id);
      }
      this.stepSleigh(dt);

      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        b.age += dt;
        if (b.mode === 'play') this.stepBall(b, dt);
        else if (b.mode === 'rail') this.stepRail(b, dt);
      }
      // ball-ball
      const bs = this.balls;
      for (let i = 0; i < bs.length; i++) {
        for (let j = i + 1; j < bs.length; j++) this.ballBall(bs[i], bs[j]);
      }
      // drains / escapes
      for (let i = bs.length - 1; i >= 0; i--) {
        const b = bs[i];
        if (!isFinite(b.x) || !isFinite(b.y) || !isFinite(b.vx) || !isFinite(b.vy)) {
          this.stats.nan++;
          this.emit('escape', b, 'nan');
          continue;
        }
        if (b.mode !== 'play') continue;
        if (b.y > this.T.drainY) { this.emit('drain', b); continue; }
        if (b.x < 2 || b.x > this.T.W - 2 || b.y < 4) {
          this.stats.escapes++;
          this.emit('escape', b, 'bounds');
        }
      }
    }

    stepFlipper(f, dt) {
      const prev = f.a;
      const on = f.pressed && this.flipperPower;
      if (on) {
        if (f.a > f.up) {
          if (f.w > -P.flipW0) f.w = -P.flipW0; // solenoid kick (also cancels a falling flipper)
          f.w = Math.max(-P.flipMaxW, f.w - P.flipAcc * dt);
          f.a += f.w * dt;
          if (f.a <= f.up) { f.a = f.up; f.w = 0; }
        } else { f.a = f.up; f.w = 0; }
      } else if (f.a < f.rest) {
        f.w = P.flipDownW;
        f.a += f.w * dt;
        if (f.a >= f.rest) { f.a = f.rest; f.w = 0; }
      } else { f.a = f.rest; f.w = 0; }
      f.dadt = (f.a - prev) / dt;
      f.dx = f.side * Math.cos(f.a); f.dy = Math.sin(f.a);
    }

    stepBall(b, dt) {
      b.vy += P.g * dt;
      const k = 1 - P.drag * dt;
      b.vx *= k; b.vy *= k;
      let sp = Math.hypot(b.vx, b.vy);
      if (sp > P.maxV) { b.vx *= P.maxV / sp; b.vy *= P.maxV / sp; sp = P.maxV; }
      const n = Math.min(10, Math.max(1, Math.ceil((sp * dt) / P.microPx)));
      const h = dt / n;
      this.hstep = h;
      b.fcNow = false;
      for (let i = 0; i < n && b.mode === 'play'; i++) {
        const ox = b.x, oy = b.y;
        b.x += b.vx * h; b.y += b.vy * h;
        this.collide(b, h);
        this.collide(b, h);
        this.antiTunnel(b, ox, oy);
        this.sensors(b, ox, oy);
      }
      // the ball has just left a swinging flipper: make sure even a shot from near the pivot goes somewhere
      if (b.fcLast && !b.fcNow && P.flipMinV > 0) {
        const v = Math.hypot(b.vx, b.vy);
        if (v > 40 && v < P.flipMinV) { b.vx *= P.flipMinV / v; b.vy *= P.flipMinV / v; }
      }
      b.fcLast = b.fcNow;
    }

    collide(b, h) {
      const cell = this.cellAt(b.x, b.y);
      if (cell) {
        for (const s of cell.s) if (s.active) this.collideSeg(b, s);
        for (const c of cell.c) this.collideCircle(b, c);
      }
      for (const f of this.flippers) this.collideFlipper(b, f);
      this.collideCaptive(b);
      this.collideToy(b);
      // plunger tip
      if (this.inLane(b)) {
        const ty = this.plungerY;
        if (b.y + b.r > ty - 1.5) {
          b.y = ty - 1.5 - b.r;
          if (b.vy > 0) b.vy = b.vy > 90 ? -b.vy * 0.25 : 0;
        }
      }
    }

    // generic contact response against a surface moving with (svx, svy)
    respond(b, nx, ny, pen, e, svx, svy, mu) {
      b.x += nx * pen; b.y += ny * pen;
      const rvx = b.vx - svx, rvy = b.vy - svy;
      const vn = rvx * nx + rvy * ny;
      if (vn >= 0) return 0;
      const ee = -vn < P.restV ? 0 : e;
      const jn = -(1 + ee) * vn;
      // tangential (Coulomb) friction
      let tx = rvx - vn * nx, ty = rvy - vn * ny;
      const vt = Math.hypot(tx, ty);
      let ft = 0;
      if (vt > 1e-6) { ft = Math.min(vt, (mu == null ? P.mu : mu) * jn * 0.35) / vt; }
      b.vx += jn * nx - tx * ft;
      b.vy += jn * ny - ty * ft;
      return -vn;
    }

    collideSeg(b, s) {
      let t = ((b.x - s.ax) * s.dx + (b.y - s.ay) * s.dy) / s.len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = s.ax + s.dx * t, cy = s.ay + s.dy * t;
      let dx = b.x - cx, dy = b.y - cy;
      const rr = b.r + s.rad;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) return;
      let d = Math.sqrt(d2), nx, ny;
      if (d < 1e-6) { nx = s.nx; ny = s.ny; d = 0; } else { nx = dx / d; ny = dy / d; }
      if (s.type === 'gate') {
        const side = (b.x - s.ax) * s.gnx + (b.y - s.ay) * s.gny;
        const vn = b.vx * s.gnx + b.vy * s.gny;
        if (side <= 0 || vn > 0) { s.swing = Math.min(1, s.swing + 0.08); return; } // passing through
        nx = s.gnx; ny = s.gny;
        const pen = rr - side;
        if (pen > 0) this.respond(b, nx, ny, pen, s.e, 0, 0);
        return;
      }
      const pen = rr - d;
      const imp = this.respond(b, nx, ny, pen, s.e, 0, 0);
      if (s.type === 'sling') {
        if (imp > 45 && s.cool <= 0) {
          const vn = b.vx * nx + b.vy * ny;
          const kick = s.kick;
          if (vn < kick) { b.vx += (kick - vn) * nx; b.vy += (kick - vn) * ny; }
          s.cool = 0.12; s.flash = 0.12;
          this.emit('sling', s, b);
        } else if (imp > 60) this.emit('hit', 'rubber', b, imp);
      } else if (s.type === 'drop') {
        s.active = false;
        this.emit('drop', s, b, imp);
      } else if (s.type === 'standup') {
        if (s.cool <= 0 && imp > 25) { s.cool = 0.25; s.flash = 0.3; this.emit('standup', s, b, imp); }
      } else if (imp > 60) {
        this.emit('hit', s.id, b, imp);
      }
    }

    collideCircle(b, c) {
      const dx = b.x - c.x, dy = b.y - c.y, rr = b.r + c.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) return;
      const d = Math.sqrt(d2) || 1e-6;
      const nx = dx / d, ny = dy / d;
      const imp = this.respond(b, nx, ny, rr - d, c.e, 0, 0);
      if (c.type === 'bumper') {
        if (c.cool <= 0) {
          const vn = b.vx * nx + b.vy * ny;
          if (vn < c.kick) { b.vx += (c.kick - vn) * nx; b.vy += (c.kick - vn) * ny; }
          c.cool = 0.09; c.flash = 0.14;
          this.emit('bumper', c, b);
        }
      } else if (imp > 60) this.emit('hit', 'post', b, imp);
    }

    collideFlipper(b, f) {
      const L = f.len;
      const ex = f.x + f.dx * L, ey = f.y + f.dy * L;
      // quick reject
      const mx = (f.x + ex) / 2, my = (f.y + ey) / 2;
      if (Math.abs(b.x - mx) > L / 2 + 14 || Math.abs(b.y - my) > L / 2 + 14) return;
      let t = ((b.x - f.x) * f.dx + (b.y - f.y) * f.dy) / L;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = f.x + f.dx * L * t, cy = f.y + f.dy * L * t;
      const R = f.r1 + (f.r2 - f.r1) * t;
      let dx = b.x - cx, dy = b.y - cy;
      const rr = b.r + R;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) return;
      let d = Math.sqrt(d2), nx, ny;
      if (d < 1e-6) { nx = f.side * f.dy; ny = -Math.abs(f.dx); d = 0; } else { nx = dx / d; ny = dy / d; }
      // surface velocity at the contact point
      const w = f.side * f.dadt;
      const px = cx + nx * R - f.x, py = cy + ny * R - f.y;
      const svx = -w * py, svy = w * px;
      const rvn = (b.vx - svx) * nx + (b.vy - svy) * ny;
      const e = -rvn > 160 ? (f.e != null ? f.e : P.flipE) : 0;
      const imp = this.respond(b, nx, ny, rr - d, e, svx, svy, Math.abs(f.dadt) > 1 ? P.flipMu : P.mu);
      // a swinging flipper always gives a usable shot, even near the pivot
      if (imp > 0 && f.dadt < -1 && P.flipFloor > 0) {
        const vn = b.vx * nx + b.vy * ny, floor = P.flipFloor * -f.dadt * L;
        if (vn < floor) { b.vx += (floor - vn) * nx; b.vy += (floor - vn) * ny; }
      }
      if (f.dadt < -1) b.fcNow = true;
      else if (P.flipRoll > 0 && Math.abs(f.dadt) < 1) {
        // rubber: a ball rolling along a resting flipper is slowed a little (wider timing windows)
        const tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty;
        const lim = P.flipRollMax;
        if (Math.abs(vt) > lim) { const k = Math.exp(-P.flipRoll * this.hstep); const nv = Math.sign(vt) * (lim + (Math.abs(vt) - lim) * k); b.vx += (nv - vt) * tx; b.vy += (nv - vt) * ty; }
      }
      if (imp > 0) {
        b.lastFlip = this.time;
        if (imp > 120) this.emit('hit', 'flipper', b, imp);
      }
    }

    // if the centre crossed a solid segment this micro-step, put it back (belt and braces)
    antiTunnel(b, ox, oy) {
      const cell = this.cellAt(b.x, b.y);
      if (!cell) return;
      for (const s of cell.s) {
        if (!s.active || s.type === 'gate') continue;
        if (segCross(ox, oy, b.x, b.y, s.ax, s.ay, s.bx, s.by)) {
          this.stats.crossings++;
          b.x = ox; b.y = oy;
          let nx = s.nx, ny = s.ny;
          if ((ox - s.ax) * nx + (oy - s.ay) * ny < 0) { nx = -nx; ny = -ny; }
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) { b.vx -= 1.3 * vn * nx; b.vy -= 1.3 * vn * ny; }
          return;
        }
      }
    }

    sensors(b, ox, oy) {
      // rollovers
      for (const r of this.rollovers) {
        const inside = (b.x - r.x) * (b.x - r.x) + (b.y - r.y) * (b.y - r.y) < r.r * r.r;
        if (inside && !b.inside.has(r.id)) { b.inside.add(r.id); r.flash = 0.25; this.emit('rollover', r, b); }
        else if (!inside && b.inside.has(r.id)) b.inside.delete(r.id);
      }
      // trigger lines
      for (const t of this.triggers) {
        if (segCross(ox, oy, b.x, b.y, t.a[0], t.a[1], t.b[0], t.b[1])) {
          const along = b.vx * t.dir[0] + b.vy * t.dir[1];
          if (t.spin != null) {
            const v = Math.abs(b.vy);
            this.spins[t.spin].w = Math.sign(-b.vy || 1) * Math.min(80, v * 0.06);
            this.emit('spinStart', v, t.id);
          } else if (t.boost) {
            if (along > 220) { const nv = Math.max(along, t.boost); b.vx *= 0.5; b.vy = -nv; this.emit('boost', b, nv); }
          } else if (along > 0) this.emit('trigger', t.id, b, along);
        }
      }
      // ramp entrance (and a safety net: a ball found inside the ramp mouth goes up the ramp)
      const re = this.rampEntry;
      if (segCross(ox, oy, b.x, b.y, re.ax, re.ay, re.bx, re.by)) {
        const along = b.vx * re.dir[0] + b.vy * re.dir[1];
        if (along > 0) { this.enterRamp(b, along); return; }
      }
      if (b.y < re.ay - 1 && b.y > re.ay - 18 && b.x > re.ax && b.x < re.bx) { this.enterRamp(b, Math.max(30, -b.vy)); return; }
      const be = this.bridgeEntry;
      if (segCross(ox, oy, b.x, b.y, be.ax, be.ay, be.bx, be.by)) {
        const along = b.vx * be.dir[0] + b.vy * be.dir[1];
        if (along > 0) { this.enterRail(b, 'bridge', along); return; }
      }
      const te = this.tramEntry;
      if (te && segCross(ox, oy, b.x, b.y, te.ax, te.ay, te.bx, te.by)) {
        const along = b.vx * te.dir[0] + b.vy * te.dir[1];
        if (along > 0) { this.enterRail(b, 'tram', along); return; }
      }
      // cathedral lock
      const Lk = this.lock;
      if (!Lk.ball && Lk.ignore <= 0) {
        const dx = b.x - Lk.x, dy = b.y - Lk.y;
        if (dx * dx + dy * dy < Lk.capR * Lk.capR) {
          const v = Math.hypot(b.vx, b.vy);
          if (v < Lk.maxV) {
            b.mode = 'lock'; b.x = Lk.x; b.y = Lk.y; b.vx = 0; b.vy = 0;
            Lk.ball = b;
            this.emit('lock', b, v);
            return;
          } else { b.vx *= 0.85; b.vy *= 0.85; }
        }
      }
      // saucer
      const S = this.saucer;
      if (!S.ball && S.ignore <= 0) {
        const dx = b.x - S.x, dy = b.y - S.y;
        if (dx * dx + dy * dy < S.capR * S.capR) {
          const v = Math.hypot(b.vx, b.vy);
          if (v < S.maxV) {
            b.mode = 'saucer'; b.x = S.x; b.y = S.y; b.vx = 0; b.vy = 0;
            S.ball = b;
            this.emit('saucer', b, v);
          } else { b.vx *= 0.85; b.vy *= 0.85; }
        }
      }
      // kickback
      const K = this.T.kickback;
      if (this.kickbackLit && b.x > K.x0 && b.x < K.x1 && b.y > K.y0 && b.y < K.y1 && b.vy > 0) {
        b.vy = K.v; b.vx = 18;
        this.kickbackLit = false;
        this.emit('kickback', b);
      }
    }

    // the chimney's up-kicker: the ball rides the wireform to the top of the upper-right lane
    ejectSaucer() {
      const S = this.saucer;
      const b = S.ball;
      if (!b) return;
      S.ball = null;
      S.ignore = 0.6;
      this.emit('saucerEject', b);
      this.enterRail(b, 'vuk', this.T.vuk.v);
    }
    ejectLock() {
      const Lk = this.lock;
      const b = Lk.ball;
      if (!b) return;
      Lk.ball = null;
      Lk.ignore = 0.7;
      b.mode = 'play';
      const jitter = (Math.random() - 0.5) * 0.14;
      const ex = Lk.eject[0], ey = Lk.eject[1] + jitter, L = Math.hypot(ex, ey);
      b.vx = (ex / L) * Lk.ejectV; b.vy = (ey / L) * Lk.ejectV;
      b.x = Lk.x + (ex / L) * 2; b.y = Lk.y + (ey / L) * 2;
      this.emit('lockEject', b);
    }
    // take a captured ball out of the world (virtual lock); returns true if there was one
    keepLock() {
      const b = this.lock.ball;
      if (!b) return false;
      this.lock.ball = null;
      this.lock.ignore = 0.7;
      this.removeBall(b);
      return true;
    }

    // ---------- snowball (captive ball) ----------
    stepCaptive(dt) {
      const C = this.cap, K = this.T.captive;
      if (C.cool > 0) C.cool -= dt;
      if (C.flash > 0) C.flash -= dt;
      C.v += P.g * K.u[1] * dt;          // the slope pulls it back to the rest spot
      C.v *= Math.exp(-dt * 0.8);
      C.s += C.v * dt;
      if (C.s < 0) { C.s = 0; C.v = C.v < -40 ? -C.v * 0.3 : 0; }
      if (C.s > K.L) {
        C.s = K.L;
        if (C.v > 0) { if (C.v > 30) { C.flash = 0.35; this.emit('snowballTop', C.v); } C.v = -C.v * 0.35; }
      }
      C.x = K.m[0] + K.u[0] * C.s; C.y = K.m[1] + K.u[1] * C.s;
    }
    collideCaptive(b) {
      const C = this.cap, K = this.T.captive;
      const dx = b.x - C.x, dy = b.y - C.y, rr = b.r + K.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) return;
      const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d;
      b.x += nx * (rr - d); b.y += ny * (rr - d);
      const un = nx * K.u[0] + ny * K.u[1];
      const vn = (b.vx - K.u[0] * C.v) * nx + (b.vy - K.u[1] * C.v) * ny;
      if (vn >= 0) return;
      const e = -vn > 60 ? 0.55 : 0;
      const j = (-(1 + e) * vn) / (1 + un * un);
      b.vx += j * nx; b.vy += j * ny;
      C.v -= j * un;
      if (-vn > 60 && C.cool <= 0) { C.cool = 0.15; this.emit('captiveHit', b, -vn); }
    }

    // ---------- the sleigh toy: a capsule gliding back and forth on its track ----------
    stepToy(dt) {
      const S = this.T.sleighToy, o = this.toy;
      if (o.cool > 0) o.cool -= dt;
      if (o.flash > 0) o.flash -= dt;
      const amp = (S.x1 - S.x0) / 2, mid = (S.x0 + S.x1) / 2;
      const w = o.on ? o.speed / amp : 0;
      o.ph += w * dt;
      o.x = mid + amp * Math.sin(o.ph);
      o.v = amp * w * Math.cos(o.ph);
    }
    collideToy(b) {
      const S = this.T.sleighToy, o = this.toy;
      if (Math.abs(b.y - o.y) > S.rad + b.r + 1 || Math.abs(b.x - o.x) > S.len / 2 + S.rad + b.r + 1) return;
      const ax = o.x - S.len / 2, bx = o.x + S.len / 2;
      const cx = b.x < ax ? ax : b.x > bx ? bx : b.x, cy = o.y;
      const dx = b.x - cx, dy = b.y - cy, rr = b.r + S.rad;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) return;
      const d = Math.sqrt(d2) || 1e-6;
      const nx = d > 1e-6 ? dx / d : 0, ny = d > 1e-6 ? dy / d : 1;
      const imp = this.respond(b, nx, ny, rr - d, 0.45, o.v, 0);
      if (imp > 50 && o.cool <= 0) { o.cool = 0.3; o.flash = 0.3; this.emit('toyHit', b, imp); }
    }

    // ---------- ramp rails ----------
    enterRamp(b, v) {
      b.mode = 'rail';
      b.rail = { kind: 'ski', phase: 'incline', s: 0, v: v, t: 0 };
      b.vx = 0; b.vy = 0;
      this.emit('rampEnter', b, v);
      this.placeOnRail(b);
    }
    enterRail(b, kind, v) {
      if (kind === 'ski') { this.enterRamp(b, v); return; }
      b.mode = 'rail';
      b.rail = { kind, phase: kind === 'bridge' || kind === 'tram' ? 'incline' : 'run', s: 0, v: v, t: 0 };
      b.vx = 0; b.vy = 0;
      this.emit(kind + 'Enter', b, v);
      this.placeOnRail(b);
    }

    pathPoint(path, s) {
      const { pts, cum } = path;
      if (s <= 0) return [pts[0][0], pts[0][1], pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]];
      for (let i = 1; i < pts.length; i++) {
        if (s <= cum[i] || i === pts.length - 1) {
          const seg = cum[i] - cum[i - 1] || 1;
          const u = Math.min(1, (s - cum[i - 1]) / seg);
          return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u, pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]];
        }
      }
      return null;
    }

    // b.lvl = which over-the-table layer the ball is drawn with (1 bridge/wires, 2 tram, 3 flight/sleigh)
    placeOnRail(b) {
      const r = b.rail, Z = this.T.rz;
      if (r.kind === 'sleigh') { b.x = this.sl.x; b.y = this.sl.y; b.z = this.sl.z; b.lvl = 3; return; }
      if (r.kind === 'tram') {
        const path = r.phase === 'incline' ? this.tramIncline : this.tramPath;
        const p = this.pathPoint(path, r.s);
        b.x = p[0]; b.y = p[1];
        b.z = r.phase === 'incline' ? Z.tramIncline(r.s, path.len) : Z.tramPath(r.s, path.len, this.tramStationS);
        b.lvl = 2;
        return;
      }
      b.lvl = 1;
      if (r.kind === 'bridge' || r.kind === 'vuk') {
        const path = r.kind === 'vuk' ? this.vukPath : r.phase === 'incline' ? this.bridgeIncline : this.bridgeRun;
        const p = this.pathPoint(path, r.s);
        b.x = p[0]; b.y = p[1];
        if (r.kind === 'vuk') b.z = Z.vuk(r.s, path.len);
        else if (r.phase === 'incline') b.z = Z.bridgeIncline(r.s, path.len);
        else b.z = Z.bridgeRun(r.s, path.len);
        return;
      }
      if (r.phase === 'incline') {
        const p = this.pathPoint(this.rampIncline, r.s);
        b.x = p[0]; b.y = p[1]; b.z = Z.skiIncline(r.s, this.rampIncline.len);
      } else if (r.phase === 'flight') {
        const F = this.T.ramp.flight;
        const u = r.t;
        b.x = F.from[0] + (F.to[0] - F.from[0]) * u;
        b.y = F.from[1] + (F.to[1] - F.from[1]) * u;
        b.z = 10 + Math.sin(u * Math.PI) * r.peak;
        b.lvl = 3;
      } else {
        const p = this.pathPoint(this.rampWire, r.s);
        b.x = p[0]; b.y = p[1];
        b.z = Z.skiWire(r.s, this.rampWire.len);
      }
    }

    // leave a rail at the end of `path`, moving along its last direction
    railExit(b, path, v, ev) {
      const p = this.pathPoint(path, path.len);
      const L = Math.hypot(p[2], p[3]) || 1;
      b.mode = 'play'; b.rail = null; b.z = 0;
      b.x = p[0]; b.y = p[1];
      b.vx = (p[2] / L) * v; b.vy = (p[3] / L) * v;
      this.emit(ev, b);
    }

    stepRail(b, dt) {
      const r = b.rail;
      if (r.kind === 'sleigh') { this.placeOnRail(b); return; } // carried: the sleigh moves it
      if (r.kind === 'tram') { this.stepTram(b, r, dt); return; }
      if (r.kind === 'vuk') {
        r.v += (this.T.vuk.v - r.v) * Math.min(1, dt * 3);
        r.s += r.v * dt;
        if (r.s >= this.vukPath.len) { this.railExit(b, this.vukPath, 90, 'vukExit'); return; }
        this.placeOnRail(b);
        return;
      }
      if (r.kind === 'bridge') {
        const Bq = this.T.bridge;
        if (r.phase === 'incline') {
          r.v -= Bq.decel * dt;
          r.s += r.v * dt;
          if (r.s >= this.bridgeIncline.len) { r.phase = 'run'; r.s = 0; this.emit('bridgeTop', b, r.v); }
          else if (r.s <= 0) {
            const p = this.pathPoint(this.bridgeIncline, 0), L = Math.hypot(p[2], p[3]);
            b.mode = 'play'; b.rail = null; b.z = 0;
            b.x = p[0]; b.y = p[1] + 1;
            b.vx = (-p[2] / L) * Math.abs(r.v); b.vy = (-p[3] / L) * Math.abs(r.v);
            this.emit('bridgeFail', b);
            return;
          }
        } else {
          r.v += (Bq.vRun - r.v) * Math.min(1, dt * 2);
          r.s += r.v * dt;
          if (r.s >= this.bridgeRun.len) {
            // the diverter at the end of the bridge sends the ball into the cathedral when the lock is lit
            if (this.divert && !this.lock.ball) {
              const Lk = this.lock;
              b.mode = 'lock'; b.rail = null; b.z = 0; b.x = Lk.x; b.y = Lk.y; b.vx = 0; b.vy = 0;
              Lk.ball = b;
              this.emit('lock', b, 0, 'bridge');
              return;
            }
            this.railExit(b, this.bridgeRun, 120, 'bridgeExit');
            return;
          }
        }
        this.placeOnRail(b);
        return;
      }
      const R = this.T.ramp;
      if (r.phase === 'incline') {
        r.v -= R.decel * dt;
        r.s += r.v * dt;
        if (r.s >= this.rampIncline.len) {
          r.phase = 'flight'; r.t = 0; r.vTop = r.v;
          r.peak = Math.min(34, 10 + r.v * 0.04);
          this.emit('rampTop', b, r.v);
        } else if (r.s <= 0) {
          // did not make it: roll back out of the entrance
          const p = this.pathPoint(this.rampIncline, 0);
          const L = Math.hypot(p[2], p[3]);
          b.mode = 'play'; b.rail = null; b.z = 0;
          b.x = p[0]; b.y = p[1] + 1;
          b.vx = (-p[2] / L) * Math.abs(r.v); b.vy = (-p[3] / L) * Math.abs(r.v);
          this.emit('rampFail', b);
          return;
        }
      } else if (r.phase === 'flight') {
        r.t += dt / R.flight.dur;
        if (r.t >= 1) { r.phase = 'wire'; r.s = 0; r.v = Math.max(240, Math.min(420, r.v)); this.emit('rampLand', b); }
      } else {
        r.v += (330 - r.v) * Math.min(1, dt * 2);
        r.s += r.v * dt;
        if (r.s >= this.rampWire.len) {
          const p = this.pathPoint(this.rampWire, this.rampWire.len);
          const L = Math.hypot(p[2], p[3]) || 1;
          b.mode = 'play'; b.rail = null; b.z = 0;
          b.x = p[0]; b.y = p[1];
          const v = Math.min(r.v, 300);
          b.vx = (p[2] / L) * v; b.vy = (p[3] / L) * v;
          this.emit('rampExit', b);
          return;
        }
      }
      this.placeOnRail(b);
    }

    // ---------- GRÅKALLBANEN ----------
    stepTram(b, r, dt) {
      const Tm = this.T.tram;
      if (r.phase === 'incline') {
        r.v -= Tm.decel * dt;
        r.s += r.v * dt;
        if (r.s >= this.tramIncline.len) { r.phase = 'run'; r.s = 0; r.lap = 0; this.emit('tramClimb', b, r.v); }
        else if (r.s <= 0) {
          // not enough speed: roll back out of the lane
          const p = this.pathPoint(this.tramIncline, 0), L = Math.hypot(p[2], p[3]);
          b.mode = 'play'; b.rail = null; b.z = 0;
          b.x = p[0]; b.y = p[1] + 1;
          b.vx = (-p[2] / L) * Math.abs(r.v); b.vy = (-p[3] / L) * Math.abs(r.v);
          this.emit('tramFail', b);
          return;
        }
        this.placeOnRail(b);
        return;
      }
      const st = this.tramStationS;
      const target = r.s < st ? Tm.vRun : Tm.vHelix;
      r.v += (target - r.v) * Math.min(1, dt * 2.5);
      const s0 = r.s;
      r.s += r.v * dt;
      if (s0 < st && r.s >= st) {
        // the station by the Tyholt tower: the shot counts here; a waiting sleigh takes the ball
        const board = this.sleighLit && (this.sl.state === 'ready' || this.sl.state === 'toStation');
        this.emit('tramTop', b, r.v);
        if (board && b.mode === 'rail') { this.boardSleigh(b); return; }
      }
      if (r.s > st) {
        // one ring of the helix every ~2*pi*r
        const lap = Math.floor((r.s - st) / (2 * Math.PI * 12.5));
        if (lap > (r.lap || 0) && r.s < this.tramHelixEndS) { r.lap = lap; this.emit('helix', b, lap); }
      }
      if (r.s >= this.tramPath.len) {
        // down the helix onto the ski jump wire
        b.rail = { kind: 'ski', phase: 'wire', s: 0, v: Math.max(240, Math.min(360, r.v)), t: 0, fromTram: true };
        this.emit('tramWire', b);
      }
      this.placeOnRail(b);
    }

    // ---------- the reindeer sleigh ----------
    boardSleigh(b) {
      const SL = this.T.sleigh, o = this.sl;
      b.rail = { kind: 'sleigh', phase: 'carry', s: 0, v: 0, t: 0 };
      o.state = 'carry'; o.path = this.slDeliver; o.s = 0; o.v = 120; o.ball = b; o.t = 0;
      o.x = SL.station[0]; o.y = SL.station[1]; o.z = SL.zStation;
      this.placeOnRail(b);
      this.emit('sleighBoard', b);
    }
    stepSleigh(dt) {
      const o = this.sl, SL = this.T.sleigh;
      if (!SL || !this.slDeliver) return;
      o.t += dt;
      const follow = (path, z0, z1, zMid) => {
        const p = this.pathPoint(path, o.s), u = Math.min(1, o.s / path.len);
        o.x = p[0]; o.y = p[1];
        const L = Math.hypot(p[2], p[3]) || 1; o.dx = p[2] / L; o.dy = p[3] / L;
        o.z = zMid == null ? z0 + (z1 - z0) * u : (u < 0.3 ? z0 + (zMid - z0) * Math.sin((u / 0.3) * Math.PI / 2) : zMid + (z1 - zMid) * ((u - 0.3) / 0.7) * ((u - 0.3) / 0.7));
      };
      if (o.state === 'home') {
        o.x = SL.home[0]; o.y = SL.home[1] + Math.sin(o.t * 1.6) * 1.2; o.z = SL.zHome; o.dx = -1; o.dy = 0;
        if (this.sleighLit) { o.state = 'toStation'; o.path = this.slTo; o.s = 0; }
      } else if (o.state === 'toStation') {
        o.s += 70 * dt;
        follow(this.slTo, SL.zHome, SL.zStation);
        if (o.s >= this.slTo.len) { o.state = 'ready'; o.t = 0; }
        else if (!this.sleighLit) { o.state = 'back'; o.path = this.slTo; o.s = this.slTo.len - o.s; o.rev = true; }
      } else if (o.state === 'ready') {
        o.x = SL.station[0]; o.y = SL.station[1] + Math.sin(o.t * 2.2) * 0.8; o.z = SL.zStation; o.dx = -1; o.dy = 0;
        if (!this.sleighLit) { o.state = 'back'; o.path = this.slTo; o.s = 0; o.rev = true; }
      } else if (o.state === 'carry') {
        o.v = Math.min(SL.v, o.v + 260 * dt);
        o.s += o.v * dt;
        follow(this.slDeliver, SL.zStation, SL.zDrop, SL.zPeak);
        const b = o.ball;
        if (b && b.rail && b.rail.kind === 'sleigh') this.placeOnRail(b);
        if (o.s >= this.slDeliver.len) {
          o.ball = null;
          o.state = 'back'; o.path = this.slBack; o.s = 0; o.rev = false;
          if (b && b.rail && b.rail.kind === 'sleigh') this.dropFromSleigh(b);
        }
      } else if (o.state === 'back') {
        o.s += SL.vBack * dt * (o.rev ? 0.3 : 1);
        if (o.rev) {
          // back up from (or towards) the station to the moon
          const s = Math.max(0, this.slTo.len - o.s);
          const p = this.pathPoint(this.slTo, s);
          o.x = p[0]; o.y = p[1]; o.z = SL.zStation + (SL.zHome - SL.zStation) * (1 - s / this.slTo.len); o.dx = 1; o.dy = 0;
          if (s <= 0) { o.state = 'home'; o.rev = false; this.emit('sleighHome'); }
        } else {
          follow(this.slBack, SL.zDrop, SL.zHome, SL.zPeak - 10);
          if (o.s >= this.slBack.len) { o.state = 'home'; this.emit('sleighHome'); }
        }
      }
    }
    // the sleigh drops the ball down the chimney (or onto the cabin roof if the chimney is busy)
    dropFromSleigh(b) {
      const S = this.saucer;
      b.rail = null; b.z = 0;
      if (!S.ball) {
        b.mode = 'saucer'; b.x = S.x; b.y = S.y; b.vx = 0; b.vy = 0;
        S.ball = b;
        this.emit('saucer', b, 0, 'sleigh');
      } else {
        b.mode = 'play'; b.x = 214; b.y = 446; b.vx = -40; b.vy = 30;
        this.emit('sleighDrop', b);
      }
    }

    ballBall(a, b) {
      if (a.mode !== 'play' || b.mode !== 'play') return;
      const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr || d2 < 1e-9) return;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      const pen = (rr - d) / 2;
      a.x -= nx * pen; a.y -= ny * pen; b.x += nx * pen; b.y += ny * pen;
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (vn < 0) {
        const j = -(1 + 0.9) * vn / 2;
        a.vx -= j * nx; a.vy -= j * ny; b.vx += j * nx; b.vy += j * ny;
        if (-vn > 80) this.emit('hit', 'ball', a, -vn);
      }
    }
  }

  function segCross(p0x, p0y, p1x, p1y, q0x, q0y, q1x, q1y) {
    const rx = p1x - p0x, ry = p1y - p0y, sx = q1x - q0x, sy = q1y - q0y;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-12) return false;
    const qpx = q0x - p0x, qpy = q0y - p0y;
    const t = (qpx * sy - qpy * sx) / den;
    const u = (qpx * ry - qpy * rx) / den;
    return t > 0 && t <= 1 && u >= 0 && u <= 1;
  }

  G.PHYS = P;
  G.World = World;
  G.segCross = segCross;
})();
