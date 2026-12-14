'use strict';
/* CURLING AI — reading the ice, planning shots, the CPU skip and the assist. Pure logic (runs in node).
   - Reader: what a skip knows about the ice. Starts from the announced ice (speed, curl) and learns from every clean
     throw (re-simulates it with the recorded sweeping on its model, compares with where the stone really went):
     speed, and the curl of each turn separately (one turn often curls more on lake ice). Its uncertainty shrinks.
   - Paths: solo trajectories of the model ice for a range of speeds and both turns (positions, velocities, spin per
     sample). Rotating a path about the release point aims it, so draws, guards, freezes, hits at an offset, peels and
     raises are solved without search; a candidate is evaluated by jumping the stone along its path to the first
     place where it could meet another stone and simulating from there (most of the trip costs nothing).
   - The CPU skip: candidates (draws over the house, guards, come-arounds behind guards, freezes, take-outs, hit-and-
     rolls both ways, peels, raises/taps, double take-outs, a throw-away), each simulated on its model, the best few
     again with execution noise; positions are valued as the expected end score (shot stones, protection, guards in
     the free guard zone, the hammer) turned into a win probability for the match situation (score, ends left,
     hammer) by a small dynamic programme. Levels differ in shot repertoire, noise samples, choice temperature,
     execution noise, how fast they read the ice and how well they sweep. */
(function () {
  const G = (window.G = window.G || {});
  const C = G.CURL;

  // ---------- reading the ice ----------
  class Reader {
    // base: the announced ice (an Ice); rate: learning rate per observation (0..1)
    constructor(base, rate) {
      this.base = base; this.rate = rate == null ? 0.5 : rate;
      this.kc = 1; this.kl = [1, 1];      // multipliers on friction and on the curl of [out-turn, in-turn]
      this.n = [0, 0]; this.nSpeed = 0; this.ver = 0;
      this.ice = null;
    }
    model() {
      if (this.ice && this.ice.ver === this.ver) return this.ice;
      const b = this.base;
      const kin = this.kl[1], kout = this.kl[0], avg = (kin + kout) / 2;
      const m = new C.Ice({ T: b.T, curl: b.curl * avg, asym: (kin - kout) / (kin + kout), fall: 0, map: 0, noise: 0, seed: b.seed });
      m.c = b.c * this.kc; m.lam = b.lam * avg;
      m.ver = this.ver;
      this.ice = m;
      return m;
    }
    // observation of a throw that did not touch another stone: the shot, the recorded sweeping (array per step),
    // where it stopped (x, y)
    learn(shot, sweeps, x, y) {
      const m = this.model();
      const s = new C.Sim(m);
      s.deliver(0, 0, shot);
      let k = 0;
      s.run(60, () => (sweeps && k < sweeps.length ? sweeps[k++] : 0));
      if (s.state[0] !== 1 && s.state[0] !== 2) return;
      const r0x = 0, r0y = C.REL_Y;
      const sMod = Math.hypot(s.x[0] - r0x, s.y[0] - r0y), sObs = Math.hypot(x - r0x, y - r0y);
      if (sObs < 8 || sMod < 8 || y > C.END) return;
      // lateral deviation from the initial line
      const dx = shot.broom - r0x, dy = C.TEE - r0y, L = Math.hypot(dx, dy), px = dy / L, py = -dx / L;
      const latMod = (s.x[0] - r0x) * px + (s.y[0] - r0y) * py, latObs = (x - r0x) * px + (y - r0y) * py;
      const a = this.rate;
      // only draws (slow stones) tell us much about the curl; any stopped stone tells us about the speed
      this.kc *= Math.pow(G.clamp(sMod / sObs, 0.85, 1.15), a);
      this.nSpeed++;
      const ti = shot.turn >= 0 ? 1 : 0;
      if (Math.abs(latMod) > 0.25 && Math.sign(latMod) === Math.sign(latObs)) {
        this.kl[ti] *= Math.pow(G.clamp(latObs / latMod, 0.6, 1.6), a);
        this.n[ti]++;
      }
      this.ver++;
    }
    // 1-sigma uncertainty of a draw's stop (along, sideways) in metres
    sigma(turn) {
      const ti = turn >= 0 ? 1 : 0;
      return [Math.sqrt(0.12 * 0.12 + Math.pow(0.9 / (1 + this.nSpeed * this.rate * 1.5), 2)), Math.sqrt(0.06 * 0.06 + Math.pow(0.35 / (1 + this.n[ti] * this.rate * 1.5), 2))];
    }
  }
  C.Reader = Reader;

  // ---------- path tables ----------
  const DT_PLAN = 1 / 120;
  // speeds: fine over the draw range, coarser for hits
  const SPEEDS = [];
  for (let v = 1.70; v < 2.26; v += 0.02) SPEEDS.push(+v.toFixed(3));
  for (let v = 2.3; v <= 4.71; v += 0.1) SPEEDS.push(+v.toFixed(3));
  C.PLAN_SPEEDS = SPEEDS;
  class Paths {
    constructor(ice) {
      this.ice = ice; this.tab = [[], []];   // [turn index][speed index] = { v, pts: Float32Array (t, x, y, vx, vy, w) per sample, n, sx, sy, sd }
      for (const ti of [0, 1]) for (const v of SPEEDS) this.tab[ti].push(this.trace(v, ti ? 1 : -1));
    }
    trace(v, turn) {
      const s = new C.Sim(this.ice);
      s.deliver(0, 0, { v, broom: 0, turn });
      const out = [];
      let lastY = -1e9;
      while (s.mov[0] && s.t < 60) {
        s.step(DT_PLAN);
        if (s.y[0] - lastY >= 0.08 || !s.mov[0]) { out.push(s.t, s.x[0], s.y[0], s.vx[0], s.vy[0], s.w[0]); lastY = s.y[0]; }
        if (s.state[0] !== 1) break;
      }
      const n = out.length / 6;
      const sx = out[(n - 1) * 6 + 1], sy = out[(n - 1) * 6 + 2];
      return { v, turn, pts: Float32Array.from(out), n, sx, sy, sd: Math.hypot(sx, sy - C.REL_Y), out: s.state[0] !== 1 };
    }
    // the release speed (and table rows) for a stop at straight-line distance d from the release, turn
    vForStop(d, turn) {
      const T = this.tab[turn >= 0 ? 1 : 0];
      for (let k = 0; k < T.length - 1; k++) {
        const a = T[k], b = T[k + 1];
        if (a.out || b.out) break;
        if (d >= a.sd && d <= b.sd) { const f = (d - a.sd) / (b.sd - a.sd); return { v: a.v + (b.v - a.v) * f, a, b, f }; }
      }
      return null;
    }
    // interpolated path rows for any speed
    rowsFor(v, turn) {
      const T = this.tab[turn >= 0 ? 1 : 0];
      let k = 0;
      while (k < T.length - 2 && T[k + 1].v < v) k++;
      const a = T[k], b = T[k + 1];
      return { a, b, f: G.clamp((v - a.v) / (b.v - a.v), 0, 1) };
    }
    // point of a table path at straight-line distance d from the release (interpolated), into o = [x, y, vx, vy, w, t]
    at(P, d, o) {
      const p = P.pts, n = P.n;
      let lo = 0, hi = n - 1;
      const dist = (k) => Math.hypot(p[k * 6 + 1], p[k * 6 + 2] - C.REL_Y);
      if (d >= dist(hi)) { for (let j = 0; j < 6; j++) o[j] = p[hi * 6 + ((j + 1) % 6)]; return false; }
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (dist(m) < d) lo = m; else hi = m; }
      const da = dist(lo), db = dist(hi), f = db > da ? (d - da) / (db - da) : 0;
      // o: x, y, vx, vy, w, t
      o[0] = p[lo * 6 + 1] + (p[hi * 6 + 1] - p[lo * 6 + 1]) * f; o[1] = p[lo * 6 + 2] + (p[hi * 6 + 2] - p[lo * 6 + 2]) * f;
      o[2] = p[lo * 6 + 3] + (p[hi * 6 + 3] - p[lo * 6 + 3]) * f; o[3] = p[lo * 6 + 4] + (p[hi * 6 + 4] - p[lo * 6 + 4]) * f;
      o[4] = p[lo * 6 + 5] + (p[hi * 6 + 5] - p[lo * 6 + 5]) * f; o[5] = p[lo * 6] + (p[hi * 6] - p[lo * 6]) * f;
      return true;
    }
    // aim so that the path of speed v (turn) passes through point (px, py): returns the broom
    aimThrough(v, turn, px, py) {
      const { a, b, f } = this.rowsFor(v, turn);
      const d = Math.hypot(px, py - C.REL_Y);
      const oa = [0, 0, 0, 0, 0, 0], ob = [0, 0, 0, 0, 0, 0];
      const okA = this.at(a, d, oa), okB = this.at(b, d, ob);
      if (!okA && !okB) return null;
      const qx = oa[0] + (ob[0] - oa[0]) * f, qy = oa[1] + (ob[1] - oa[1]) * f;
      const th = Math.atan2(px, py - C.REL_Y) - Math.atan2(qx, qy - C.REL_Y);
      return Math.tan(th) * (C.TEE - C.REL_Y);
    }
    // a draw to rest at (tx, ty): { v, broom } or null
    drawTo(tx, ty, turn) {
      const d = Math.hypot(tx, ty - C.REL_Y);
      const r = this.vForStop(d, turn);
      if (!r) return null;
      const sx = r.a.sx + (r.b.sx - r.a.sx) * r.f, sy = r.a.sy + (r.b.sy - r.a.sy) * r.f;
      const th = Math.atan2(tx, ty - C.REL_Y) - Math.atan2(sx, sy - C.REL_Y);
      return { v: r.v, broom: Math.tan(th) * (C.TEE - C.REL_Y), turn };
    }
  }
  C.Paths = Paths;

  // ---------- fast evaluation: jump along the path, then simulate ----------
  // place the delivered stone on its (rotated) table path at the first point where it could meet another stone
  C.fastDeliver = function (sim, paths, id, team, shot) {
    const { a, b, f } = paths.rowsFor(shot.v, shot.turn);
    const th = Math.atan2(shot.broom, C.TEE - C.REL_Y);
    const cs = Math.cos(th), sn = Math.sin(th);
    // the rotated path is approximated by stepping in straight-line distance
    const others = [];
    for (let i = 0; i < C.MAXN; i++) if (sim.state[i] === 1 && i !== id) others.push(i);
    const oa = [0, 0, 0, 0, 0, 0], ob = [0, 0, 0, 0, 0, 0];
    const dEnd = Math.min(a.sd, b.sd);
    let d = 1;
    const rot = (o) => { const x = o[0], y = o[1] - C.REL_Y; o[0] = x * cs + y * sn; o[1] = C.REL_Y - x * sn + y * cs; const vx = o[2], vy = o[3]; o[2] = vx * cs + vy * sn; o[3] = -vx * sn + vy * cs; };
    let best = null;
    for (; d < dEnd + 0.5; d += 0.25) {
      const okA = paths.at(a, d, oa), okB = paths.at(b, d, ob);
      const p = [0, 0, 0, 0, 0, 0];
      for (let j = 0; j < 6; j++) p[j] = oa[j] + (ob[j] - oa[j]) * f;
      rot(p);
      best = p;
      if (!okA || !okB) break;
      let near = false;
      for (const i of others) { const dx = sim.x[i] - p[0], dy = sim.y[i] - p[1]; if (dx * dx + dy * dy < (2 * C.R + 0.45) * (2 * C.R + 0.45)) { near = true; break; } }
      if (near || Math.abs(p[0]) + C.R > C.HALF_W - 0.05 || p[1] - C.R > C.BACK - 0.1) break;
    }
    // back off a little so the contact happens inside the simulation
    sim.deliver(id, team, shot);
    if (best && d > 2) {
      sim.x[id] = best[0]; sim.y[id] = best[1]; sim.vx[id] = best[2]; sim.vy[id] = best[3]; sim.w[id] = best[4]; sim.t = best[5];
      if (Math.hypot(best[2], best[3]) < 0.004) sim.mov[id] = 0;
    }
  };

  // ---------- win probability ----------
  // hammer team's end result distribution (points for the hammer team; negative = steal), elite-ish
  const END_DIST = [[3, 0.07], [2, 0.21], [1, 0.30], [0, 0.12], [-1, 0.21], [-2, 0.07], [-3, 0.02]];
  const WP = new Map();
  // probability that "we" win with score difference d (ours - theirs), e ends left, h = 1 if we have the hammer
  C.winProb = function wp(d, e, h) {
    if (e <= 0) { if (d > 0) return 1; if (d < 0) return 0; return h ? 0.74 : 0.26; }
    d = G.clamp(d, -12, 12);
    const key = d * 1000 + e * 10 + h;
    if (WP.has(key)) return WP.get(key);
    let p = 0;
    for (const [s, q] of END_DIST) {
      const ours = h ? s : -s;                 // points to us
      const nh = s === 0 ? h : (ours > 0 ? 0 : 1);
      p += q * wp(d + ours, e - 1, nh);
    }
    WP.set(key, p);
    return p;
  };

  // ---------- position value ----------
  // the expected end score for `team` (positive = good) after the shot, ctx: { left: [stones left team0, team1], hammer }
  C.evalPos = function (sim, team, ctx) {
    const left = ctx.left[0] + ctx.left[1];
    const c = sim.count();
    if (left === 0) return c.team < 0 ? 0 : (c.team === team ? c.n : -c.n);
    const opp = 1 - team;
    const stage = G.clamp(left / 12, 0, 1);       // 1 early in the end, 0 at the end
    let E = 0;
    if (c.team >= 0) {
      const sgn = c.team === team ? 1 : -1;
      for (let k = 0; k < c.n; k++) {
        const i = c.order[k];
        // protection: is there a stone in front (towards the hack) within a stone's width of its line?
        const g = C.guarded(sim, i);
        const base = k === 0 ? 1 : 0.85;
        // an open stone early in the end is likely to be removed; a guarded one is worth nearly a point
        E += sgn * base * (g ? 0.9 + 0.1 * (1 - stage) : 0.3 + 0.7 * (1 - stage));
      }
      // a second team's stone sitting second: their potential
      if (c.n < c.order.length) E -= sgn * 0.12 * stage;
    }
    // other stones in the house: back-ups
    for (const i of c.order) { if (c.order.indexOf(i) < c.n) continue; E += (sim.team[i] === team ? 1 : -1) * 0.1 * stage; }
    // guards in the free guard zone
    const hammer = ctx.hammer;
    for (let i = 0; i < C.MAXN; i++) {
      if (!sim.inFGZ(i)) continue;
      const own = sim.team[i] === team ? 1 : -1;
      const hasH = sim.team[i] === hammer;
      const ax = Math.abs(sim.x[i]);
      let v = 0;
      if (!hasH) v = ax < 0.75 ? 0.3 : 0.08;                  // centre guards help the team without the hammer
      else v = ax > 0.45 && ax < 1.6 ? 0.24 : 0.04;           // corner guards help the hammer team
      // a guard is only useful if there is something to guard or time to use it
      E += own * v * stage;
    }
    // the hammer's latent value
    E += (hammer === team ? 1 : -1) * 0.55 * Math.min(1, left / 4);
    return E;
  };
  // a stone is guarded if another stone lies in front of it (towards the hack) and within 2R of its straight line from the release
  C.guarded = function (sim, i) {
    const x = sim.x[i], y = sim.y[i], dx = x, dy = y - C.REL_Y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    for (let j = 0; j < C.MAXN; j++) {
      if (j === i || sim.state[j] !== 1) continue;
      const rx = sim.x[j], ry = sim.y[j] - C.REL_Y, along = rx * ux + ry * uy;
      if (along > L - 0.05 || along < L - 9) continue;
      const lat = Math.abs(rx * uy - ry * ux);
      if (lat < 2 * C.R * 0.9) return true;
    }
    return false;
  };
  // the win probability for `team` from an expected end score E (normal spread by the stones left)
  C.valueOf = function (E, team, ctx, m) {
    const left = ctx.left[0] + ctx.left[1];
    const sd = 0.45 + 0.2 * left;
    const d0 = m.score[team] - m.score[1 - team];
    const endsLeft = m.ends - m.end - 1;
    const weH = ctx.hammer === team ? 1 : 0;
    let p = 0, tot = 0;
    for (let s = -6; s <= 6; s++) {
      const q = Math.exp(-0.5 * Math.pow((s - E) / sd, 2));
      const nh = s === 0 ? weH : (s > 0 ? 0 : 1);
      p += q * C.winProb(d0 + s, endsLeft, nh); tot += q;
    }
    return p / tot;
  };

  // ---------- levels ----------
  C.LEVELS = {
    lett: { id: 'lett', name: 'LETT', sv: 0.038, sb: 0.16, k: 2, top: 4, temp: 0.06, rate: 0.15, sweep: 0.45, ply: 0, types: { draw: 1, guard: 1, hit: 1 }, bias: 0 },
    middels: { id: 'middels', name: 'MIDDELS', sv: 0.02, sb: 0.085, k: 4, top: 6, temp: 0.02, rate: 0.35, sweep: 0.8, ply: 3, types: { draw: 1, guard: 1, hit: 1, roll: 1, freeze: 1, peel: 1, around: 1, raise: 1 }, bias: -0.15 },
    vanskelig: { id: 'vanskelig', name: 'VANSKELIG', sv: 0.0095, sb: 0.042, k: 8, top: 9, temp: 0.0, rate: 0.6, sweep: 1, ply: 6, types: { draw: 1, guard: 1, hit: 1, roll: 1, freeze: 1, peel: 1, around: 1, raise: 1, double: 1, away: 1 }, bias: -0.3 },
  };

  const REPLY_TYPES = { draw: 1, hit: 1, freeze: 1, around: 1, roll: 1 };
  // ---------- the CPU skip ----------
  // planning is a generator (time-sliced in the browser, run to the end in node)
  class Skip {
    constructor(level, base, seed) {
      this.L = C.LEVELS[level] || C.LEVELS.middels;
      this.reader = new Reader(base, this.L.rate);
      this.rng = G.RNG((seed || 1) * 613 + 5);
      this.paths = null; this.pathsVer = -1;
    }
    ensurePaths() {
      if (!this.paths || this.pathsVer !== this.reader.ver) { this.paths = new Paths(this.reader.model()); this.pathsVer = this.reader.ver; }
      return this.paths;
    }
    // candidate shots for the position: [{ type, shot: {v, broom, turn}, target: {x, y} | stone id, label }]
    candidates(m, reply) {
      const sim = m.sim, team = m.team(), P = this.paths, T = reply ? REPLY_TYPES : this.L.types, out = [];
      const add = (type, shot, info) => { if (shot && isFinite(shot.v) && isFinite(shot.broom) && Math.abs(shot.broom) < 3.2) out.push(Object.assign({ type, shot }, info || {})); };
      const left = m.left(team) + m.left(1 - team);
      const early = m.n < m.fgzN + 2;
      const turns = [1, -1];
      // draws over the house
      if (reply) { for (const [tx, ty] of [[0, 0], [-0.6, -0.55], [0.6, -0.55], [-0.6, 0.6], [0.6, 0.6]]) for (const t of turns) add('draw', P.drawTo(tx, ty, t), { tx, ty }); }
      else for (const ty of [-1.15, -0.55, 0, 0.6, 1.15]) for (const tx of [-0.9, -0.45, 0, 0.45, 0.9]) for (const t of turns) {
        if (Math.hypot(tx, ty) > 1.5) continue;
        add('draw', P.drawTo(tx, ty, t), { tx, ty });
      }
      // guards (centre, and corner guards for the hammer team)
      if (T.guard && left > 3 && !reply) for (const ty of [-4.4, -3.0]) for (const tx of [-1.25, -0.5, 0, 0.5, 1.25]) for (const t of turns) add('guard', P.drawTo(tx, ty, t), { tx, ty });
      const opp = [], own = [];
      for (let i = 0; i < C.MAXN; i++) if (sim.state[i] === 1) (sim.team[i] === team ? own : opp).push(i);
      const vHit = 2.9, vPeel = 4.1, vTap = 2.3;
      for (const i of opp) {
        const x = sim.x[i], y = sim.y[i];
        if (T.hit) for (const t of turns) add('hit', P.aimThrough(vHit, t, x, y - 0.0) != null ? { v: vHit, broom: P.aimThrough(vHit, t, x, y), turn: t } : null, { target: i });
        if (T.roll) for (const t of turns) for (const off of [-0.13, 0.13]) {
          const b = P.aimThrough(vHit - 0.25, t, x + off, y);
          if (b != null) add('roll', { v: vHit - 0.25, broom: b, turn: t }, { target: i, off });
        }
        if (T.peel && y < C.TEE - C.HOUSE + 0.2) for (const t of turns) { const b = P.aimThrough(vPeel, t, x, y); if (b != null) add('peel', { v: vPeel, broom: b, turn: t }, { target: i }); }
        if (T.freeze && Math.hypot(x, y) < C.HOUSE + 0.5) for (const t of turns) add('freeze', P.drawTo(x + (t > 0 ? -0.02 : 0.02), y - 2 * C.R - 0.03, t), { target: i });
        if (T.raise) for (const t of turns) { const b = P.aimThrough(vTap, t, x, y); if (b != null) add('tap', { v: vTap, broom: b, turn: t }, { target: i }); }
      }
      // doubles: aim between two opponent stones (hit the nearer one thin towards the other)
      if (T.double && opp.length >= 2) for (const i of opp) for (const j of opp) {
        if (i === j || sim.y[j] < sim.y[i]) continue;
        const ax = sim.x[j] - sim.x[i], ay = sim.y[j] - sim.y[i], L = Math.hypot(ax, ay);
        if (L > 2.2) continue;
        // contact point on i so it flies towards j: shooter centre at i - 2R * dir(i->j)
        const px = sim.x[i] - 2 * C.R * ax / L, py = sim.y[i] - 2 * C.R * ay / L;
        for (const t of turns) { const b = P.aimThrough(3.2, t, px, py); if (b != null) add('double', { v: 3.2, broom: b, turn: t }, { target: i, target2: j }); }
      }
      for (const i of own) {
        const x = sim.x[i], y = sim.y[i];
        // come-arounds behind own and opponent guards
        if (T.around && sim.inFGZ(i)) for (const t of turns) for (const dy of [2.6, 3.6]) { const ty = Math.min(1.0, y + dy); add('around', P.drawTo(x + (t > 0 ? 0.25 : -0.25) * 0, ty, t), { tx: x, ty }); }
        if (T.raise && y < C.TEE) for (const t of turns) { const b = P.aimThrough(vTap - 0.1, t, x, y); if (b != null) add('raise', { v: vTap - 0.1, broom: b, turn: t }, { target: i }); }
      }
      for (const i of opp) {
        if (T.around && sim.inFGZ(i)) for (const t of turns) for (const dy of [2.6, 3.6]) { const ty = Math.min(1.0, sim.y[i] + dy); add('around', P.drawTo(sim.x[i], ty, t), { tx: sim.x[i], ty }); }
      }
      // throw it away (blank an end with the hammer)
      if (T.away && !reply && team === m.hammer && m.n >= m.total - 2) add('away', { v: 3.6, broom: 1.9, turn: -1 });
      return out;
    }
    // simulate a candidate on the model; returns the value for `team` (and keeps the resulting position in this.last)
    trial(m, cand, noise, rng) {
      const sim = m.sim.clone();
      sim.ice = this.paths.ice;
      const team = m.team(), id = m.stoneId(team, m.stoneNo());
      const shot = Object.assign({}, cand.shot);
      if (noise) {
        const g = () => { let s = 0; for (let i = 0; i < 4; i++) s += rng(); return (s - 2) * 1.7320508; };
        // plan for one's own mistakes a little pessimistically (robust shots win ties)
        shot.v *= 1 + 1.4 * this.L.sv * g() * (shot.v < 2.3 ? 0.55 : 1);
        shot.broom += 1.4 * this.L.sb * g();
      }
      // free guard zone: remember the protected guards
      const prot = [];
      if (m.n < m.fgzN) for (let i = 0; i < C.MAXN; i++) if (sim.team[i] !== team && sim.inFGZ(i)) prot.push(i);
      C.fastDeliver(sim, this.paths, id, team, shot);
      sim.active = -1;
      let steps = 0;
      while (sim.anyMoving() && steps < 9000) { sim.step(DT_PLAN); steps++; }
      // the rules
      if (sim.state[id] === 1 && sim.y[id] - C.R <= C.HOG && !sim.hit[id]) sim.state[id] = 3;
      for (const g of prot) if (sim.state[g] !== 1) { const s0 = m.sim.clone(); s0.ice = sim.ice; this.last = s0; return this.value(m, s0, team, true); }
      for (let i = 0; i < C.MAXN; i++) if (sim.state[i] === 2) sim.state[i] = 3;
      this.last = sim;
      return this.value(m, sim, team, false);
    }
    value(m, sim, team, fgzFoul) {
      const left = [m.left(0), m.left(1)];
      left[team]--;
      const ctx = { left, hammer: m.hammer };
      const E = C.evalPos(sim, team, ctx);
      const v = C.valueOf(E, team, ctx, m);
      return v + 0.004 * E - (fgzFoul ? 0.002 : 0);
    }
    // the planning generator: yields between chunks of work; the result ends in this.plan
    *think(m) {
      this.ensurePaths();
      yield 1;
      const cands = this.candidates(m);
      const rng = this.rng;
      let k = 0;
      for (const c of cands) { c.v0 = this.trial(m, c, false); if (++k % 6 === 0) yield 1; }
      cands.sort((a, b) => b.v0 - a.v0);
      // a short list: the best few, plus the best of every kind of shot (so a guard gets a fair hearing)
      // (one turn per target: the mirror image of a shot adds little)
      const key = (c) => c.type + ':' + (c.target != null ? c.target : (c.tx || 0).toFixed(2) + ',' + (c.ty || 0).toFixed(2));
      const top = [], keys = new Set();
      for (const c of cands) { if (top.length >= Math.max(2, this.L.top - 3)) break; if (!keys.has(key(c))) { keys.add(key(c)); top.push(c); } }
      const seen = new Set(top.map((c) => c.type));
      for (const c of cands) { if (top.length >= this.L.top + 3) break; if (!seen.has(c.type)) { seen.add(c.type); keys.add(key(c)); top.push(c); } }
      for (const c of cands) { if (top.length >= this.L.top) break; if (!keys.has(key(c))) { keys.add(key(c)); top.push(c); } }
      for (const c of top) {
        let s = c.v0 * 0.25, w = 0.25;
        for (let j = 0; j < this.L.k; j++) { s += this.trial(m, c, true, rng); w += 1; if (++k % 6 === 0) yield 1; }
        c.val = s / w;
      }
      // the opponent's best reply to the most promising shots (what makes guards, freezes and come-arounds worth it)
      const nPly = this.L.ply, leftAll = m.left(0) + m.left(1);
      if (nPly && leftAll > 1) {
        top.sort((a, b) => b.val - a.val);
        let pen = 0, np = 0;
        for (const c of top.slice(0, nPly)) {
          this.trial(m, c, false);
          const after = this.last;
          const m2 = Object.create(m);
          m2.sim = after; m2.n = m.n + 1;
          const theirs = this.candidates(m2, true);
          const bests = [];
          for (const r of theirs) { bests.push(this.trial(m2, r, false)); if (++k % 8 === 0) yield 1; }
          if (!bests.length) bests.push(0.5);
          // our value after their best reply (they are good but not perfect: the best and the third best averaged)
          bests.sort((a, b) => b - a);
          const theirBest = (bests[0] + (bests[2] != null ? bests[2] : bests[0])) / 2;
          const ours = 1 - theirBest;
          c.reply = ours;
          const p = Math.max(0, c.v0 - ours) * 0.8;
          c.val -= p; pen += p; np++;
        }
        // the rest get the average penalty (no free pass for not being looked at)
        for (const c of top.slice(nPly)) c.val -= np ? pen / np : 0;
      }
      top.sort((a, b) => b.val - a.val);
      this.top = top;
      let pick = top[0];
      if (this.L.temp > 0 && top.length > 1) {
        // softmax over the top few
        const ws = top.map((c) => Math.exp((c.val - top[0].val) / this.L.temp));
        let r = rng() * ws.reduce((a, b) => a + b, 0);
        for (let i = 0; i < top.length; i++) { r -= ws[i]; if (r <= 0) { pick = top[i]; break; } }
      }
      this.plan = pick || { type: 'draw', shot: { v: 2.0, broom: 0, turn: 1 } };
      this.plan.cands = cands.length;
      return this.plan;
    }
    plan_(m) { const g = this.think(m); let r; do { r = g.next(); } while (!r.done); return this.plan; }
    // what the CPU actually throws: the plan with execution noise (and a little lighter: it sweeps it up)
    execute(rng) {
      const s = Object.assign({}, this.plan.shot);
      const g = () => { let q = 0; for (let i = 0; i < 4; i++) q += rng(); return (q - 2) * 1.7320508; };
      if (s.v < 2.3 && (this.plan.type === 'draw' || this.plan.type === 'guard' || this.plan.type === 'around' || this.plan.type === 'freeze')) {
        // aim a little light and sweep it up
        const ice = this.paths.ice, d = C.distForV(s.v, ice);
        s.v = C.vForDist(Math.max(1, d + this.L.bias), ice);
      }
      s.v *= 1 + this.L.sv * g() * (s.v < 2.3 ? 0.55 : 1);
      s.broom += this.L.sb * g();
      return s;
    }
    // sweeping decision for the moving stone (live): target { x, y } where it should stop (draws) or null (hits:
    // keep the line); returns 0..1
    sweepCall(sim, id, target, rng) {
      if (!target || sim.state[id] !== 1 || !sim.mov[id]) return 0;
      const L = this.L;
      const pred = (sw) => {
        const s = new C.Sim(this.paths.ice);
        s.place(0, 0, sim.x[id], sim.y[id]); s.vx[0] = sim.vx[id]; s.vy[0] = sim.vy[id]; s.w[0] = sim.w[id]; s.mov[0] = 1; s.active = 0; s.sweep = sw;
        let n = 0; while (s.mov[0] && n < 8000) { s.step(DT_PLAN); n++; }
        return s.y[0];
      };
      const y0 = pred(0);
      const want = target.y;
      if (y0 >= want - 0.05) return 0;
      const y1 = pred(1);
      // sloppy sweepers misjudge
      const err = (1 - L.sweep) * (rng() - 0.5) * 1.2;
      if (y1 + err < want - 0.6) return L.sweep > 0.7 ? 0 : 1;     // hopeless: a good skip saves the legs
      return 1;
    }
  }
  C.Skip = Skip;

  // the live prediction used by the assist and the skip's calls: where the stone stops with no more sweeping and with
  // full sweeping from now on (model ice). Returns [x0, y0, x1, y1].
  C.reach = function (ice, sim, id) {
    const r = [0, 0, 0, 0];
    for (const sw of [0, 1]) {
      const s = new C.Sim(ice);
      s.place(0, 0, sim.x[id], sim.y[id]); s.vx[0] = sim.vx[id]; s.vy[0] = sim.vy[id]; s.w[0] = sim.w[id]; s.mov[0] = 1; s.active = 0; s.sweep = sw;
      let n = 0; while (s.mov[0] && n < 8000) { s.step(DT_PLAN); n++; }
      r[sw * 2] = s.x[0]; r[sw * 2 + 1] = s.y[0];
    }
    return r;
  };
})();
