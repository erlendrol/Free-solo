'use strict';
/* CURLING SIM — stone physics on pebbled ice and the rules of the game. Pure logic (runs in node), deterministic
   (fixed 240 Hz step, seeded noise, no Math.random).
   Sheet coordinates (m): x across the sheet (+ = right, looking down the sheet from the hack), y along it, 0 = the
   far tee line (the button is at (0, 0)), stones travel towards +y. Dimensions as WCF.
   Physics (empirical, calibrated against real draw times and curl):
   - friction: a = c / sqrt(v) along the path (the friction coefficient rises as the stone slows, as measured on
     pebbled ice). c from the ice's hog-to-tee time: a draw to the button takes ~14 s hog-to-hog and ~24 s hog-to-tee.
   - curl: a sideways acceleration towards the rotation (clockwise = right) of lam * a_long * v^-0.8 (capped), so a
     stone curls little while fast and "falls" at the end; ~1.1 m for a draw, ~12 cm for a normal take-out. Stones
     with little rotation curl less (tanh). Rotation slows with the stone (w ~ v^0.6).
   - sweeping (0..1): friction -8.5 %, curl -50 % while swept: full sweeping from the hand ≈ +2.9 m, from the far hog
     line ≈ +0.6 m; the stone holds its line.
   - the ice: match parameters (speed, curl, one turn curling more than the other, a slight fall across the lake ice),
     a smooth map of slower/faster and straighter/swingier patches, and a little per-throw noise (pebble, debris).
   - collisions: discs (19.1 kg, r 14.55 cm), restitution 0.86, stone-on-stone friction 0.2 (spin transfer), exact
     time of impact (rewind/advance inside the step) so cut angles are right, several passes per step for chains.
   Rules: hog line, back line, side lines, free guard zone (the first FGZ_N stones of an end may not remove an opponent's
   guard: the position is restored and the delivered stone removed), scoring, hammer, blank ends, extra end on a tie. */
(function () {
  const G = (window.G = window.G || {});
  const C = (G.CURL = G.CURL || {});

  // ---------- geometry ----------
  C.R = 0.1455;                 // stone radius (circumference 914 mm)
  C.MASS = 19.1;
  C.I = 0.5 * C.MASS * C.R * C.R * 0.9;
  C.HOUSE = 1.829; C.R8 = 1.219; C.R4 = 0.610; C.BUTTON = 0.152;
  C.TEE = 0; C.BACK = 1.829; C.HOG = -6.401;
  C.NEAR_TEE = -34.747; C.NEAR_HOG = C.NEAR_TEE + 6.401; C.HACK = C.NEAR_TEE - 3.658; C.FAR_HACK = 3.658;
  C.END = 5.486; C.START = C.NEAR_TEE - 5.486; C.HALF_W = 2.375;
  C.REL_Y = C.NEAR_HOG - 1.6;     // where the stone leaves the hand
  C.STEP = 1 / 240;
  C.E = 0.86; C.MU_S = 0.2;
  C.SWEEP_MU = 0.085; C.SWEEP_CURL = 0.5;
  C.W0 = 1.0;                    // rotation at release (rad/s): ~2.5-3 turns on a draw
  C.MAXN = 16;

  // ---------- the ice ----------
  // o: { T: hog-to-tee time of a draw (s), curl: curl of a draw (m), asym: +- (in-turn curls more if > 0),
  //      fall: sideways drift (m at the house for a draw), map: 0..1 amplitude of the patches, seed, noise: 0..1 }
  class Ice {
    constructor(o) {
      o = o || {};
      this.T = o.T || 24; this.curl = o.curl == null ? 1.1 : o.curl; this.asym = o.asym || 0; this.fall = o.fall || 0;
      this.mapAmp = o.map == null ? 0 : o.map; this.seed = o.seed || 1; this.noise = o.noise == null ? 0 : o.noise;
      const vh = 28.35 / (0.6 * this.T);
      this.c = (2 / 3) * Math.pow(vh, 1.5) / this.T;
      // curl ratio: calibrated so a draw to the button curls `curl` metres (see tools/curling_test.js)
      this.lam = 0.1085 * (this.curl / 1.09);
      // the fall: a constant sideways acceleration that moves a 26 s draw `fall` metres
      this.fallA = this.fall * 2 / (26 * 26);
      this.buildMap();
    }
    // smooth patches: mu factor (0.97..1.03) and curl factor (0.88..1.12) on a grid (bilinear)
    buildMap() {
      const r = G.RNG(this.seed * 7919 + 13), nx = 7, ny = 26;
      this.mx = nx; this.my = ny;
      this.mapMu = new Float32Array(nx * ny); this.mapCu = new Float32Array(nx * ny);
      const a = this.mapAmp;
      // a few broad "waves" rather than white noise: lake ice has long faster lanes and slower patches
      const p = [r() * 6, r() * 6, r() * 6, r() * 6];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const u = i / (nx - 1), v = j / (ny - 1);
        const m = Math.sin(u * 2.7 + p[0]) * 0.6 + Math.sin(v * 7.1 + p[1] + u * 1.3) * 0.4 + (r() - 0.5) * 0.35;
        const c = Math.sin(u * 3.3 + p[2]) * 0.5 + Math.sin(v * 5.3 + p[3] - u) * 0.5 + (r() - 0.5) * 0.35;
        this.mapMu[j * nx + i] = 1 + 0.03 * a * m;
        this.mapCu[j * nx + i] = 1 + 0.12 * a * c;
      }
    }
    // map factors at (x, y): writes [mu, curl] into o
    at(x, y, o) {
      if (!this.mapAmp) { o[0] = 1; o[1] = 1; return o; }
      const fx = G.clamp((x + C.HALF_W) / (2 * C.HALF_W), 0, 1) * (this.mx - 1), fy = G.clamp((y - C.START) / (C.END - C.START), 0, 1) * (this.my - 1);
      const ix = Math.min(this.mx - 2, fx | 0), iy = Math.min(this.my - 2, fy | 0), tx = fx - ix, ty = fy - iy;
      const k = iy * this.mx + ix, M = this.mapMu, Cu = this.mapCu, n = this.mx;
      o[0] = (M[k] * (1 - tx) + M[k + 1] * tx) * (1 - ty) + (M[k + n] * (1 - tx) + M[k + n + 1] * tx) * ty;
      o[1] = (Cu[k] * (1 - tx) + Cu[k + 1] * tx) * (1 - ty) + (Cu[k + n] * (1 - tx) + Cu[k + n + 1] * tx) * ty;
      return o;
    }
    curlFac(turn) { return 1 + this.asym * turn; }
    // per-throw noise (mu factor, curl factor) from an rng
    throwNoise(rng) {
      if (!this.noise) return [1, 1];
      const g = () => { let s = 0; for (let i = 0; i < 4; i++) s += rng(); return (s - 2) * 1.7320508; };   // ~N(0,1)
      return [1 + 0.006 * this.noise * g(), 1 + 0.045 * this.noise * g()];
    }
    // a copy with the same speed/curl but without hidden structure (what a skip "knows" before reading the ice)
    nominal() { return new Ice({ T: this.T, curl: this.curl, asym: 0, fall: 0, map: 0, noise: 0, seed: this.seed }); }
  }
  C.Ice = Ice;
  // 1-sigma spread of a draw's stop from throw to throw on known ice, from the per-throw noise (along, sideways; m):
  // the stop ellipse of the full help line (checked against sampled throws in tools/curling_test.js)
  C.THROW_SIG = [0.18, 0.05];
  // match ice from a seed: speed 22.5..26 s, curl 0.8..1.5 m, a turn bias, a fall, patches
  C.randomIce = function (seed) {
    const r = G.RNG(seed * 31 + 7);
    return new Ice({ T: +(22.5 + r() * 3.5).toFixed(1), curl: +(0.8 + r() * 0.7).toFixed(2), asym: +((r() - 0.5) * 0.24).toFixed(3), fall: +((r() - 0.5) * 0.3).toFixed(2), map: 1, noise: 1, seed });
  };

  // ---------- the simulation ----------
  const N = C.MAXN;
  class Sim {
    constructor(ice) {
      this.ice = ice || new Ice();
      this.x = new Float64Array(N); this.y = new Float64Array(N); this.vx = new Float64Array(N); this.vy = new Float64Array(N);
      this.w = new Float64Array(N); this.ang = new Float64Array(N);
      this.muN = new Float64Array(N).fill(1); this.cuN = new Float64Array(N).fill(1);
      this.state = new Uint8Array(N);      // 0 = unused, 1 = in play, 2 = out (sliding into the snow), 3 = removed
      this.mov = new Uint8Array(N);
      this.hit = new Uint8Array(N);        // touched another stone during this shot (hog line exception)
      this.team = new Uint8Array(N); for (let i = 0; i < N; i++) this.team[i] = i < 8 ? 0 : 1;
      this.t = 0; this.active = -1; this.sweep = 0; this.events = []; this.rec = null;
      this.tmp = [0, 0];
    }
    clone() {
      const s = new Sim(this.ice);
      for (const k of ['x', 'y', 'vx', 'vy', 'w', 'ang', 'muN', 'cuN', 'state', 'mov', 'hit', 'team']) s[k].set(this[k]);
      s.t = this.t; s.active = this.active; s.sweep = this.sweep;
      return s;
    }
    copyFrom(o) {
      for (const k of ['x', 'y', 'vx', 'vy', 'w', 'ang', 'muN', 'cuN', 'state', 'mov', 'hit', 'team']) this[k].set(o[k]);
      this.t = o.t; this.active = o.active; this.sweep = o.sweep;
      return this;
    }
    place(i, team, x, y) { this.state[i] = 1; this.team[i] = team; this.x[i] = x; this.y[i] = y; this.vx[i] = this.vy[i] = this.w[i] = 0; this.mov[i] = 0; this.ang[i] = 0; this.muN[i] = this.cuN[i] = 1; }
    // deliver stone i: shot { v (release speed, m/s), broom (x at the far tee line the stone is aimed at), turn (+1 clockwise = in-turn for a right-hander, curls right; -1 counter-clockwise) }
    deliver(i, team, shot, noise) {
      const x0 = 0, y0 = C.REL_Y;
      const dx = shot.broom - x0, dy = C.TEE - y0, L = Math.hypot(dx, dy);
      this.state[i] = 1; this.team[i] = team; this.x[i] = x0; this.y[i] = y0;
      this.vx[i] = shot.v * dx / L; this.vy[i] = shot.v * dy / L; this.w[i] = C.W0 * (shot.turn >= 0 ? 1 : -1); this.ang[i] = 0;
      this.muN[i] = noise ? noise[0] : 1; this.cuN[i] = noise ? noise[1] : 1;
      this.mov[i] = 1; this.hit.fill(0); this.active = i; this.events.length = 0; this.t = 0;
    }
    anyMoving() { for (let i = 0; i < N; i++) if (this.mov[i]) return true; return false; }
    // one fixed step
    step(dt) {
      dt = dt || C.STEP;
      const ice = this.ice, X = this.x, Y = this.y, VX = this.vx, VY = this.vy, W = this.w, f = this.tmp;
      for (let i = 0; i < N; i++) {
        if (!this.mov[i]) continue;
        const vx = VX[i], vy = VY[i], v = Math.hypot(vx, vy);
        if (this.state[i] === 2) {
          // out of play: ploughing into the snow at the side / the back of the sheet
          const nv = v - 2.6 * dt;
          if (nv <= 0.01) { this.mov[i] = 0; VX[i] = VY[i] = W[i] = 0; continue; }
          VX[i] = vx * nv / v; VY[i] = vy * nv / v; X[i] += VX[i] * dt; Y[i] += VY[i] * dt; this.ang[i] += W[i] * dt; W[i] *= 0.97;
          if (Y[i] > C.END + 0.6) { Y[i] = C.END + 0.6; this.mov[i] = 0; }
          continue;
        }
        if (v < 0.004) { this.mov[i] = 0; VX[i] = VY[i] = W[i] = 0; continue; }
        const dx = vx / v, dy = vy / v;
        ice.at(X[i], Y[i], f);
        const sw = i === this.active ? this.sweep : 0;
        const vv = v < 0.03 ? 0.03 : v;
        const along = ice.c * f[0] * this.muN[i] / Math.sqrt(vv) * (1 - C.SWEEP_MU * sw);
        const wi = W[i], spin = Math.tanh(wi / 0.05);
        let ratio = ice.lam * Math.pow(vv, -0.8);
        if (ratio > 0.8) ratio = 0.8;
        const lat = ratio * along * spin * f[1] * this.cuN[i] * ice.curlFac(wi >= 0 ? 1 : -1) * (1 - C.SWEEP_CURL * sw);
        // accelerations: along -dir, sideways to the right of the path (dy, -dx) for clockwise rotation, + the fall
        const ax = -dx * along + dy * lat + ice.fallA, ay = -dy * along - dx * lat;
        const nvx = vx + ax * dt, nvy = vy + ay * dt;
        if (nvx * vx + nvy * vy <= 0) { this.mov[i] = 0; VX[i] = VY[i] = W[i] = 0; continue; }
        X[i] += (vx + nvx) * 0.5 * dt; Y[i] += (vy + nvy) * 0.5 * dt;
        VX[i] = nvx; VY[i] = nvy;
        // rotation slows with the stone (w ~ v^0.6)
        W[i] = wi * (1 - 0.6 * along * dt / vv);
        this.ang[i] += wi * dt;
        // lines
        if (Math.abs(X[i]) + C.R > C.HALF_W) this.out(i, 'side');
        else if (Y[i] - C.R > C.BACK) this.out(i, 'back');
      }
      this.collide(dt);
      this.t += dt;
    }
    out(i, why) {
      if (this.state[i] !== 1) return;
      this.state[i] = 2;
      this.events.push({ t: this.t, kind: 'out', i, why, x: this.x[i], y: this.y[i] });
    }
    collide(dt) {
      const X = this.x, Y = this.y, VX = this.vx, VY = this.vy, W = this.w, R2 = 2 * C.R, st = this.state;
      for (let pass = 0; pass < 4; pass++) {
        let any = false;
        for (let i = 0; i < N; i++) {
          if (st[i] !== 1 || !this.mov[i]) continue;
          for (let j = 0; j < N; j++) {
            // each pair once: a moving i against every stone, two moving stones only from the lower index
            if (j === i || st[j] !== 1 || (this.mov[j] && j < i)) continue;
            const ddx = X[j] - X[i], ddy = Y[j] - Y[i];
            if (ddx > R2 || ddx < -R2 || ddy > R2 || ddy < -R2) continue;
            const d2 = ddx * ddx + ddy * ddy;
            if (d2 >= R2 * R2) continue;
            // relative velocity of j w.r.t. i
            const ux = VX[j] - VX[i], uy = VY[j] - VY[i];
            const du = ddx * ux + ddy * uy;
            if (du >= 0) {
              // separating (or resting): just push apart
              const d = Math.sqrt(d2) || 1e-6, pen = (R2 - d) * 0.5 + 1e-5;
              X[i] -= ddx / d * pen; Y[i] -= ddy / d * pen; X[j] += ddx / d * pen; Y[j] += ddy / d * pen;
              continue;
            }
            any = true;
            // rewind both to the moment of contact
            const uu = ux * ux + uy * uy;
            let tau = uu > 1e-12 ? (-du - Math.sqrt(Math.max(0, du * du - uu * (d2 - R2 * R2)))) / uu : 0;
            // tau solves |d + u t| = 2R for t <= 0 (going back in time); clamp to the step
            tau = -tau; if (!(tau >= 0)) tau = 0; if (tau > dt * 2) tau = dt * 2;
            X[i] -= VX[i] * tau; Y[i] -= VY[i] * tau; X[j] -= VX[j] * tau; Y[j] -= VY[j] * tau;
            let nx = X[j] - X[i], ny = Y[j] - Y[i];
            const d = Math.hypot(nx, ny) || 1e-6; nx /= d; ny /= d;
            const vn = (VX[i] - VX[j]) * nx + (VY[i] - VY[j]) * ny;     // closing speed along the normal
            const m = C.MASS;
            if (vn > 0) {
              const Jn = (1 + C.E) * vn / (2 / m);
              VX[i] -= Jn / m * nx; VY[i] -= Jn / m * ny; VX[j] += Jn / m * nx; VY[j] += Jn / m * ny;
              // friction at the contact: tangential relative velocity including the spins
              const tx = -ny, ty = nx;
              // contact point velocity of a disc at offset r: (w * r.y, -w * r.x) (w > 0 clockwise from above)
              const rix = C.R * nx, riy = C.R * ny, rjx = -rix, rjy = -riy;
              const cix = VX[i] + W[i] * riy, ciy = VY[i] - W[i] * rix, cjx = VX[j] + W[j] * rjy, cjy = VY[j] - W[j] * rjx;
              const ut = (cix - cjx) * tx + (ciy - cjy) * ty;
              const kt = 2 / m + 2 * C.R * C.R / C.I;
              let Jt = -ut / kt;
              const lim = C.MU_S * Jn;
              if (Jt > lim) Jt = lim; else if (Jt < -lim) Jt = -lim;
              VX[i] += Jt / m * tx; VY[i] += Jt / m * ty; VX[j] -= Jt / m * tx; VY[j] -= Jt / m * ty;
              // angular impulses (w = -Omega_z)
              W[i] -= (rix * ty - riy * tx) * Jt / C.I;
              W[j] -= (rjx * -ty - rjy * -tx) * Jt / C.I;
              this.mov[i] = 1; this.mov[j] = 1; this.hit[i] = 1; this.hit[j] = 1;
              this.events.push({ t: this.t, kind: 'hit', i, j, v: vn, x: (X[i] + X[j]) / 2, y: (Y[i] + Y[j]) / 2 });
            }
            X[i] += VX[i] * tau; Y[i] += VY[i] * tau; X[j] += VX[j] * tau; Y[j] += VY[j] * tau;
            // never leave them overlapping
            const ex = X[j] - X[i], ey = Y[j] - Y[i], e2 = ex * ex + ey * ey;
            if (e2 < R2 * R2) { const e = Math.sqrt(e2) || 1e-6, pen = (R2 - e) * 0.5 + 1e-5; X[i] -= ex / e * pen; Y[i] -= ey / e * pen; X[j] += ex / e * pen; Y[j] += ey / e * pen; }
          }
        }
        if (!any) break;
      }
    }
    // run until every stone is at rest (or maxT); optional sweep(t, sim) -> 0..1 each step; rec: record every k steps
    run(maxT, sweepFn, recEvery) {
      maxT = maxT || 60;
      let k = 0;
      while (this.anyMoving() && this.t < maxT) {
        if (sweepFn) this.sweep = sweepFn(this.t, this);
        this.step(C.STEP);
        if (recEvery && ++k % recEvery === 0) this.record();
      }
      this.sweep = 0;
      return this;
    }
    record() {
      if (!this.rec) this.rec = [];
      const f = new Float32Array(N * 3 + 1);
      f[0] = this.t;
      for (let i = 0; i < N; i++) { f[1 + i * 3] = this.state[i] ? this.x[i] : 1e4; f[2 + i * 3] = this.y[i]; f[3 + i * 3] = this.ang[i]; }
      this.rec.push(f);
    }
    // stones in play
    inPlay(i) { return this.state[i] === 1; }
    dist(i) { return Math.hypot(this.x[i], this.y[i]); }
    inHouse(i) { return this.state[i] === 1 && Math.hypot(this.x[i], this.y[i]) <= C.HOUSE + C.R; }
    inFGZ(i) { return this.state[i] === 1 && this.y[i] < C.TEE && this.y[i] - C.R > C.HOG && Math.hypot(this.x[i], this.y[i]) > C.HOUSE + C.R; }
    // the count if the end ended now: { team (-1 = none), n, order: [stone ids closest first] }
    count() {
      const ids = [];
      for (let i = 0; i < N; i++) if (this.inHouse(i)) ids.push(i);
      ids.sort((a, b) => this.dist(a) - this.dist(b));
      if (!ids.length) return { team: -1, n: 0, order: ids };
      const t = this.team[ids[0]];
      let n = 0;
      while (n < ids.length && this.team[ids[n]] === t) n++;
      return { team: t, n, order: ids };
    }
  }
  C.Sim = Sim;

  // ---------- sweepers: one finger (or the CPU) drives two sweepers who tire ----------
  class Sweepers {
    constructor() { this.st = [1, 1]; this.eff = 0; this.cmd = [0, 0]; }
    reset(k) { this.st[0] = Math.min(1, this.st[0] + (k == null ? 1 : k)); this.st[1] = Math.min(1, this.st[1] + (k == null ? 1 : k)); this.eff = 0; this.cmd[0] = this.cmd[1] = 0; }
    // cmd: rub intensity 0..1 for each sweeper (a single finger drives both); returns the effective sweep 0..1
    update(dt, a, b) {
      if (b == null) b = a;
      const c = [a, b];
      let e = 0;
      for (let k = 0; k < 2; k++) {
        const x = G.clamp(c[k], 0, 1);
        this.cmd[k] = x;
        const s = this.st[k];
        e += x * (0.35 + 0.65 * s);
        // ~14 s of all-out sweeping empties a sweeper (~9 s above 60 %); resting recovers slowly during the throw
        this.st[k] = G.clamp(s - x * x * 0.07 * dt + (x < 0.15 ? 0.035 * dt : 0), 0, 1);
      }
      this.eff = e / 2;
      return this.eff;
    }
  }
  C.Sweepers = Sweepers;

  // ---------- the match ----------
  // o: { ends: 4|6|8, stones: per team (8 standard, 6, 4), hammer: team with the last stone in end 1, seed, ice }
  class Match {
    constructor(o) {
      o = o || {};
      this.ends = o.ends || 6; this.baseEnds = this.ends; this.per = o.stones || 8; this.seed = o.seed || 1;
      this.ice = o.ice || C.randomIce(this.seed);
      this.hammer = o.hammer == null ? 1 : o.hammer;
      this.fgzN = Math.max(2, Math.round(5 * this.per / 8));
      this.end = 0; this.score = [0, 0]; this.endPts = []; this.n = 0; this.over = false; this.extra = false;
      this.sim = new Sim(this.ice);
      this.log = [];
    }
    get total() { return this.per * 2; }
    team() { return this.n % 2 === 0 ? 1 - this.hammer : this.hammer; }
    stoneNo() { return this.n >> 1; }                       // 0-based stone number of the current team
    stoneId(team, k) { return team * 8 + k; }
    left(team) { const thrown = team === this.team() ? this.n >> 1 : (this.n + 1) >> 1; return this.per - thrown; }
    // start a shot: remember the position (free guard zone) and deliver
    deliver(shot, noise) {
      const team = this.team(), id = this.stoneId(team, this.stoneNo());
      this.snap = this.sim.clone();
      this.fgzGuards = [];
      if (this.n < this.fgzN) for (let i = 0; i < N; i++) if (this.sim.team[i] !== team && this.sim.inFGZ(i)) this.fgzGuards.push(i);
      this.shot = { team, id, shot: Object.assign({}, shot), n: this.n };
      this.sim.deliver(id, team, shot, noise || this.ice.throwNoise(G.RNG(this.seed * 977 + this.end * 131 + this.n * 7 + 3)));
      return id;
    }
    // after all stones are at rest: the hog line and the free guard zone; next stone. Returns what happened.
    finishShot() {
      const s = this.sim, id = this.shot.id, res = { id, team: this.shot.team, hog: false, fgz: false, removed: [] };
      if (s.state[id] === 1 && s.y[id] - C.R <= C.HOG && !s.hit[id]) { s.state[id] = 3; s.mov[id] = 0; res.hog = true; }
      for (const g of this.fgzGuards) if (s.state[g] !== 1) res.fgz = true;
      if (res.fgz) {
        // a removed guard: everything goes back, the delivered stone is taken out
        s.copyFrom(this.snap);
        s.state[id] = 3;
      }
      for (let i = 0; i < N; i++) if (s.state[i] === 2) { s.state[i] = 3; s.mov[i] = 0; }
      for (let i = 0; i < N; i++) if (this.snap.state[i] === 1 && s.state[i] !== 1) res.removed.push(i);
      s.active = -1;
      this.n++;
      this.log.push(res);
      return res;
    }
    endDone() { return this.n >= this.total; }
    // score the end: returns { team, pts }; sets up the next end (or the extra end / the result)
    scoreEnd() {
      const c = this.sim.count();
      const r = { team: c.team, pts: c.n, end: this.end };
      const row = [0, 0];
      if (c.team >= 0) { row[c.team] = c.n; this.score[c.team] += c.n; this.hammer = 1 - c.team; }
      this.endPts.push(row);
      this.end++;
      this.n = 0;
      this.sim = new Sim(this.ice);
      if (this.end >= this.ends) {
        if (this.score[0] === this.score[1]) { this.ends++; this.extra = true; r.extra = true; }
        else { this.over = true; r.over = true; r.winner = this.score[0] > this.score[1] ? 0 : 1; }
      }
      return r;
    }
    winner() { return this.over ? (this.score[0] > this.score[1] ? 0 : 1) : -1; }
    // save / load (plain objects)
    save() {
      const s = this.sim, st = [];
      for (let i = 0; i < N; i++) if (s.state[i] === 1) st.push([i, s.team[i], +s.x[i].toFixed(4), +s.y[i].toFixed(4)]);
      return { ends: this.ends, baseEnds: this.baseEnds, per: this.per, seed: this.seed, hammer: this.hammer, end: this.end, score: this.score.slice(), endPts: this.endPts.map((r) => r.slice()), n: this.n, over: this.over, extra: this.extra, stones: st, ice: { T: this.ice.T, curl: this.ice.curl, asym: this.ice.asym, fall: this.ice.fall, map: this.ice.mapAmp, noise: this.ice.noise, seed: this.ice.seed } };
    }
    static load(o) {
      if (!o || typeof o !== 'object' || !Array.isArray(o.score) || !Array.isArray(o.stones)) return null;
      const m = new Match({ ends: o.baseEnds || o.ends, stones: o.per, seed: o.seed, hammer: o.hammer, ice: new Ice(o.ice || {}) });
      m.ends = o.ends; m.end = o.end | 0; m.score = o.score.slice(0, 2).map((v) => v | 0); m.endPts = (o.endPts || []).map((r) => [r[0] | 0, r[1] | 0]);
      m.n = o.n | 0; m.over = !!o.over; m.extra = !!o.extra;
      for (const [i, t, x, y] of o.stones) if (i >= 0 && i < N && isFinite(x) && isFinite(y)) m.sim.place(i, t, x, y);
      return m;
    }
  }
  C.Match = Match;

  // ---------- weight scale (the UI): w 0..1 -> release speed ----------
  // 0..W_DRAW: where a stone would stop on the given ice (linear in distance: the finger points at a place on the
  // sheet, ~20 px per metre); W_DRAW..1: hit weights, linear in speed up to a peel.
  C.W_DRAW = 0.62; C.Y_MIN = -9.5; C.Y_MAX = C.FAR_HACK; C.V_PEEL = 4.6;
  // speed that stops a straight stone (no sweeping) at distance s from the release on ice (c): s = 0.4 v^2.5 / c
  C.vForDist = (s, ice) => Math.pow(Math.max(0, s) * ice.c / 0.4, 0.4);
  C.distForV = (v, ice) => 0.4 * Math.pow(v, 2.5) / ice.c;
  // the curl shortens the path's straight-line reach a little; a small correction measured in the tests
  C.wToV = function (w, ice) {
    w = G.clamp(w, 0, 1);
    if (w <= C.W_DRAW) { const y = C.Y_MIN + (C.Y_MAX - C.Y_MIN) * w / C.W_DRAW; return C.vForDist(y - C.REL_Y, ice) * 1.0012; }
    const v0 = C.vForDist(C.Y_MAX - C.REL_Y, ice) * 1.0012;
    return v0 + (C.V_PEEL - v0) * (w - C.W_DRAW) / (1 - C.W_DRAW);
  };
  C.vToW = function (v, ice) {
    const v0 = C.vForDist(C.Y_MAX - C.REL_Y, ice) * 1.0012;
    if (v <= v0) { const y = C.REL_Y + C.distForV(v / 1.0012, ice); return G.clamp((y - C.Y_MIN) / (C.Y_MAX - C.Y_MIN) * C.W_DRAW, 0, C.W_DRAW); }
    return G.clamp(C.W_DRAW + (v - v0) / (C.V_PEEL - v0) * (1 - C.W_DRAW), C.W_DRAW, 1);
  };
  C.wStopY = (w) => C.Y_MIN + (C.Y_MAX - C.Y_MIN) * G.clamp(w, 0, C.W_DRAW) / C.W_DRAW;
  // names of the weights (for the meter and the CPU's calls)
  C.weightName = function (w) {
    if (w < C.W_DRAW) {
      const y = C.wStopY(w);
      if (y - C.R <= C.HOG) return KAL.t('FOR LETT', 'TOO LIGHT');
      if (y < -C.HOUSE - 0.6) return KAL.t('GARD', 'GUARD');
      if (y < -C.HOUSE + 0.1) return KAL.t('FORAN HUSET', 'FRONT OF THE HOUSE');
      if (y <= C.BACK) return KAL.t('I HUSET', 'IN THE HOUSE');
      return KAL.t('BAK HUSET', 'BEHIND THE HOUSE');
    }
    const k = (w - C.W_DRAW) / (1 - C.W_DRAW);
    return k < 0.18 ? KAL.t('DYTT', 'TAP-BACK') : k < 0.45 ? KAL.t('KONTROLL', 'CONTROL') : k < 0.75 ? KAL.t('UTSLAG', 'TAKE-OUT') : 'PEEL';
  };
})();
