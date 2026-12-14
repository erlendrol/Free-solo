'use strict';
/* KAPP (pure logic, runs in node): KAPPFLYGING, a race through gates over the town, in the spirit of the old
   cave-flying races: up into the sky through some gates, down between the roofs through others, in a fixed order;
   the last one is the finish. A gate is two striped flag poles with the gate's number on their flags: fly between
   the tips of the poles (either way). A pole points away from the gap and runs on to a wall or roof when there is
   one near (else it ends in a lamp in the air). A course is one of the levels' towns without its loads, plus the gates.
   GateRun = one sleigh in a race: its gates, its clock, its crashes. After a crash it waits in the air at the last
   gate it passed (or on the start pad) until its pilot gives gas; there is no fuel to think about.
   GateBot = the robot pilot of a GateRun (the CPU racers, and the tests that prove every course can be flown). */
(function () {
  const G = window.G, S = G.SIM;
  const K = (G.KAPP = {});

  // gates: [x, y, axis, half width]. axis 'v': the flags above and below the gap (fly through sideways); 'h': left
  // and right (fly up or down through); left out: across the way from the gate before to the one after. The gap is
  // HW m each way from the centre unless a wall is nearer. The base level's ceiling (thin air) can be raised with top.
  K.COURSES = [
    {
      id: 'byrunden', name: KAL.t('BYRUNDEN', 'TOWN LOOP'), place: 'Møllenberg', base: 'provetur', top: 66,
      gates: [[34, 24], [66, 44], [100, 56], [128, 33, 'h'], [156, 14], [183, 16], [215, 9], [185, 34], [140, 50], [95, 30], [69, 15], [44, 26], [12, 22]],
    },
    {
      id: 'kaia', name: KAL.t('KAIA', 'THE QUAY'), place: 'Solsiden', base: 'solsiden', top: 84,
      gates: [[190, 46], [150, 8], [118, 4], [100, 30], [60, 12], [24, 26], [-8, 3], [-25, 14, 'h'], [-74, 18]],
    },
    {
      id: 'spiret', name: KAL.t('SPIRET', 'THE SPIRE'), place: 'Nidarosdomen', base: 'domen', top: 122,
      gates: [[-14, 24], [15, 12], [41, 40, 'h'], [77, 38], [111, 100], [132, 33], [170, 6], [202, 18], [240, 28]],
    },
  ];
  K.byId = (id) => K.COURSES.find((c) => c.id === id) || K.COURSES[0];
  K.index = (id) => Math.max(0, K.COURSES.findIndex((c) => c.id === id));

  K.build = function (id) {
    const c = K.byId(id);
    const W = G.LEVELS.build(c.base, { race: true });
    W.course = c; W.name = c.name; W.place = c.place;
    if (c.top) W.top = c.top;
    W.gates = c.gates.map((g, i) => ({ i, x: g[0], y: g[1], ax: g[2] || null, hw: g[3] || HW }));
    for (const g of W.gates) shape(W, g);
    W.fuel = 1e9;
    return W;
  };
  const HW = 4.5, POLE = 2.6;
  K.HW = HW;
  // a gate's shape: which way it stands, where its two tips are (a = the low / left one), and the poles
  function shape(W, g) {
    const n = W.gates.length, p = g.i ? W.gates[g.i - 1] : { x: W.pads.home.x, y: W.pads.home.y + 3 }, q = W.gates[g.i + 1];
    const dx = q ? q.x - p.x : g.x - p.x, dy = q ? q.y - p.y : g.y - p.y;
    g.axis = g.ax || (Math.abs(dx) >= Math.abs(dy) ? 'v' : 'h');
    const ux = g.axis === 'v' ? 0 : 1, uy = g.axis === 'v' ? 1 : 0;
    g.ux = ux; g.uy = uy; g.nx = -uy; g.ny = ux;
    // the way the race goes through it (along the normal): +1 or -1
    g.dir = (dx * g.nx + dy * g.ny) < 0 ? -1 : 1;
    // how far the gap reaches each way: up to hw, and 1.2 m short of a wall
    const reach = (sx, sy) => {
      for (let s = 0.5; s <= g.hw + 1.2; s += 0.25) if (!circleFree(W, g.x + sx * s, g.y + sy * s, 0.5)) return Math.max(0.6, s - 1.2);
      return g.hw;
    };
    const r0 = reach(-ux, -uy), r1 = reach(ux, uy);
    g.a = [g.x - ux * r0, g.y - uy * r0]; g.b = [g.x + ux * r1, g.y + uy * r1];
    g.gap = r0 + r1;
    g.fin = g.i === n - 1;
    // the poles: from each tip outwards, on to the first wall or roof (a mast down to a roof may be 14 m long, others
    // 8 m: longer ones look like a barrier), else POLE m long with a lamp at the end
    g.poles = [[g.a, -ux, -uy], [g.b, ux, uy]].map(([t, ox, oy]) => {
      let len = POLE, anchored = false;
      for (let s = 0.3, max = oy < 0 ? 14 : 8; s <= max; s += 0.25) {
        if (!circleFree(W, t[0] + ox * s, t[1] + oy * s, 0.08)) { len = s + 0.35; anchored = true; break; }
      }
      return { x: t[0], y: t[1], ox, oy, len, anchored };
    });
  }
  K.shape = shape;
  // the start places on the home pad (no two sleighs on top of each other; they do not touch in the air either)
  K.startSpot = function (W, slot) {
    const p = W.pads.home, k = [-1.5, -0.5, 0.5, 1.5][slot & 3], w = Math.min(3, (p.x1 - p.x0 - 3.8) / 3);
    return { x: p.x + k * w, y: p.y + S.FOOT + 0.002 };
  };

  // the distance from a point to a segment
  // does the step p -> q cross the segment a -> b
  const side = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  K.crosses = function (px, py, qx, qy, a, b) {
    const d1 = side(a[0], a[1], b[0], b[1], px, py), d2 = side(a[0], a[1], b[0], b[1], qx, qy);
    if ((d1 > 0 && d2 > 0) || (d1 < 0 && d2 < 0) || (d1 === 0 && d2 === 0)) return false;
    const d3 = side(px, py, qx, qy, a[0], a[1]), d4 = side(px, py, qx, qy, b[0], b[1]);
    return !((d3 > 0 && d4 > 0) || (d3 < 0 && d4 < 0));
  };
  const segDist = (px, py, ax, ay, bx, by) => {
    const ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey;
    const t = l > 1e-9 ? G.clamp(((px - ax) * ex + (py - ay) * ey) / l, 0, 1) : 0;
    return Math.hypot(px - ax - ex * t, py - ay - ey * t);
  };
  K.segDist = segDist;
  // the part of the gate's line at least m in from both tips
  K.inner = function (g, m) {
    const k = Math.min(m, g.gap / 2 - 0.3);
    return [[g.a[0] + g.ux * k, g.a[1] + g.uy * k], [g.b[0] - g.ux * k, g.b[1] - g.uy * k]];
  };

  // ---------- one sleigh in a race ----------
  class GateRun {
    constructor(W, o) {
      o = o || {};
      this.W = W; this.slot = o.slot || 0;
      this.F = new S.Flight(W, { assist: o.assist || 'normal' });
      this.F.fuelMax = this.F.fuel = 1e9;
      const p = K.startSpot(W, this.slot);
      this.F.spawn(p.x, p.y);
      this.F.landed = 'home'; this.F.lastPad = 'home'; this.F.landT = 1; this.F.cLT = this.F.cRT = 0.12;
      this.next = 0; this.time = 0; this.live = false; this.done = false; this.finT = 0;
      this.crashes = 0; this.respawnT = 0; this.hold = false; this.events = [];
      // (what play's Run reads from a mission)
      this.started = false; this.starGot = []; this.refuelling = false; this.penalty = 0;
    }
    get total() { return this.time; }
    get gate() { return this.W.gates[this.next] || null; }
    task() { return { kind: 'gate', g: this.gate }; }
    go() { this.live = true; this.started = true; }
    step(L, R) {
      const F = this.F, W = this.W, ev = this.events;
      ev.length = 0;
      if (!this.live) { F.step(false, false); return; }
      // waiting in the air after a crash: until the pilot gives gas
      if (this.hold) {
        if (L || R) { this.hold = false; ev.push({ type: 'unhold' }); }
        else { if (!this.done) this.time += S.DT; F.t += S.DT; F.tl = F.tr = 0; return; }
      }
      if (!this.done) this.time += S.DT;
      const x0 = F.x, y0 = F.y;
      F.step(L, R);
      for (const e of F.events) ev.push(e);
      // (a robot that has got stuck gives up: a crash, back to the last gate)
      if (this.pending && !F.dead) { F.crash(this.pending); ev.push(F.events[F.events.length - 1]); }
      this.pending = null;
      const g = this.gate;
      if (g && !F.dead && K.crosses(x0, y0, F.x, F.y, g.a, g.b)) {
        this.next++;
        const fin = this.next >= W.gates.length;
        ev.push({ type: 'gate', i: g.i, x: F.x, y: F.y, left: W.gates.length - this.next, fin });
        if (fin && !this.done) { this.done = true; this.finT = this.time; ev.push({ type: 'finish', time: this.time }); }
      }
      if (F.dead) {
        this.respawnT += S.DT;
        if (this.respawnT > 1.6) { this.respawnT = 0; this.crashes++; this.respawn(); }
      }
    }
    respawn() {
      const F = this.F, W = this.W, g = W.gates[this.next - 1];
      if (g) {
        F.spawn(g.x, g.y);
        F.offT = 1;
        this.hold = true;
      } else {
        const p = K.startSpot(W, this.slot);
        F.spawn(p.x, p.y); F.landed = 'home'; F.landT = 1; F.cLT = F.cRT = 0.12;
      }
      this.events.push({ type: 'respawn', gate: g ? g.i : -1 });
    }
    // how far along the course (for the places while racing): gates passed, then nearness to the next one
    progress() { const g = this.gate; return this.done ? 1e6 - this.finT : this.next * 1000 - (g ? Math.hypot(g.x - this.F.x, g.y - this.F.y) : 0); }
  }
  K.GateRun = GateRun;

  // ---------- where a sleigh fits: a grid over the course, and the way to each gate ----------
  // Cells of NAV m: free when a circle the size of the sleigh (plus a margin) at the centre touches nothing and is not
  // in the water; cells close to a wall cost more, so the way keeps some air around it. For each gate, the cost of
  // the cheapest way there from every cell (Dijkstra, eight neighbours), made when first asked for.
  const NAV = 2, RFREE = 2.1, RNEAR = 4;
  function circleFree(W, x, y, r) {
    const hit = { d: 0, nx: 0, ny: 0, P: null };
    if (W.inWater(x, y - r)) return false;
    const a = W.cell(x - r), b = W.cell(x + r);
    for (const P of a) if (S.circleHit(P, x, y, r, hit)) return false;
    if (b !== a) for (const P of b) if (S.circleHit(P, x, y, r, hit)) return false;
    return true;
  }
  K.circleFree = circleFree;
  K.nav = function (W) {
    if (W.nav) return W.nav;
    const x0 = W.x0 - 4, y0 = -6, nx = Math.ceil((W.x1 + 4 - x0) / NAV) + 1, ny = Math.ceil((W.top + 14 - y0) / NAV) + 1;
    const free = new Uint8Array(nx * ny), cost = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * NAV, y = y0 + j * NAV, k = j * nx + i;
      free[k] = circleFree(W, x, y, RFREE) ? 1 : 0;
      cost[k] = free[k] ? (circleFree(W, x, y, RNEAR) ? 1 : 2.2) + (y > W.top ? 0.5 : 0) : 0;
    }
    const N = { x0, y0, nx, ny, free, cost, fields: [] };
    N.cellOf = (x, y) => [Math.round((x - x0) / NAV), Math.round((y - y0) / NAV)];
    N.pos = (i, j) => [x0 + i * NAV, y0 + j * NAV];
    N.field = (gi) => N.fields[gi] || (N.fields[gi] = dijkstra(N, W.gates[gi]));
    W.nav = N;
    return N;
  };
  function dijkstra(N, g) {
    // (doubles: a float32 copy of a distance would no longer match the one in the heap)
    const { nx, ny, free, cost } = N, n = nx * ny, D = new Float64Array(n).fill(1e9);
    // the cells on the line between the tips (a little in from them) start at 0
    const heap = [];
    const push = (k, d) => { heap.push([d, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const [a, b] = K.inner(g, 1), [ci, cj] = N.cellOf(g.x, g.y), rr = Math.ceil((g.gap / 2 + 2) / NAV);
    for (let j = cj - rr; j <= cj + rr; j++) for (let i = ci - rr; i <= ci + rr; i++) {
      if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
      const [px, py] = N.pos(i, j);
      if (segDist(px, py, a[0], a[1], b[0], b[1]) <= 1.3) { const k = j * nx + i; D[k] = 0; push(k, 0); }
    }
    const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (heap.length) {
      const [d, k] = pop();
      if (d > D[k]) continue;
      const i = k % nx, j = (k - i) / nx;
      for (const [di, dj, w] of nb) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
        const q = b * nx + a;
        if (!free[q] && D[k] > 0) continue;
        // diagonal steps only where both sides are free (no cutting corners)
        if (di && dj && (!free[j * nx + a] || !free[b * nx + i])) continue;
        const nd = d + w * (free[q] ? (cost[q] + cost[k]) / 2 : 6);
        if (nd < D[q]) { D[q] = nd; push(q, nd); }
      }
    }
    return D;
  }

  // ---------- the robot pilot ----------
  // Follows the way to the next gate: it aims at the farthest point of the way it can see in a straight line (and
  // fly to without touching anything), as fast as its skill allows where the way is long and straight, and only so
  // fast that it can still brake or turn in the air it has ahead. The low-level flying (a wanted velocity -> tilt
  // and thrust -> the two on/off engines) is the level bot's, with a racer's limits.
  // v: top speed, A: the braking it plans with, acc: how hard it steers
  K.SKILL = [{ v: 6, A: 2.2, acc: 3, name: KAL.t('ROLIG', 'EASY') }, { v: 8, A: 2.7, acc: 3.7, name: KAL.t('MIDDELS', 'MEDIUM') }, { v: 13.5, A: 4.2, acc: 5.4, name: KAL.t('RASK', 'FAST') }];
  class GateBot extends S.Bot {
    constructor(R, o) {
      super({ F: R.F, W: R.W, done: false }, o);
      o = o || K.SKILL[1];
      this.R = R; this.v = o.v || 10; this.A = o.A || 3.2; this.acc = o.acc || 4.3; this.tilt = o.tilt || 0.75; this.stuckT = 0; this.bestD = 1e9; this.lastNext = -1;
      this.N = K.nav(R.W); this.planT = 0; this.path = []; this.lead = o.lead != null ? o.lead : 1.2;
    }
    // a straight line the sleigh can fly (sampled every metre)
    clear(x0, y0, x1, y1, r) {
      const W = this.R.W, d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d);
      for (let i = 1; i <= n; i++) { const t = i / n; if (!circleFree(W, G.lerp(x0, x1, t), G.lerp(y0, y1, t), r || 1.7)) return false; }
      return true;
    }
    // the way from here: down the gate's field, cell by cell (up to 60 m)
    walk(g) {
      const N = this.N, D = N.field(g.i), F = this.R.F, out = [];
      let [i, j] = N.cellOf(F.x, F.y);
      const at = (a, b) => (a < 0 || b < 0 || a >= N.nx || b >= N.ny ? 1e9 : D[b * N.nx + a]);
      // from a wall or the pad, start at the best cell nearby
      if (at(i, j) >= 1e9 || !N.free[j * N.nx + i]) {
        let best = null;
        for (let b = j - 3; b <= j + 3; b++) for (let a = i - 3; a <= i + 3; a++) { const d = at(a, b) + Math.hypot(a - i, b - j) * 3; if (at(a, b) < 1e9 && (!best || d < best[0])) best = [d, a, b]; }
        if (!best) return out;
        i = best[1]; j = best[2];
      }
      for (let s = 0; s < 30; s++) {
        out.push(N.pos(i, j));
        if (at(i, j) === 0) break;
        let bi = i, bj = j, bd = at(i, j);
        for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) { const d = at(a, b); if (d < bd) { bd = d; bi = a; bj = b; } }
        if (bi === i && bj === j) break;
        i = bi; j = bj;
      }
      return out;
    }
    // free air from a point along a direction (up to max m)
    rayFree(x, y, ux, uy, max) {
      const W = this.R.W;
      for (let d = 1; d <= max; d++) if (!circleFree(W, x + ux * d, y + uy * d, 1.9)) return d - 1;
      return max;
    }
    // where to fly through the gate: the point on its line (well in from the tips: more so when the sleigh slides
    // sideways along the line) with the shortest way on to the gate after it; the aim is a little past that point,
    // straight on from the sleigh (so the line from the sleigh crosses the gate right there)
    through(g) {
      const F = this.R.F, g2 = this.R.W.gates[g.i + 1], vu = Math.abs(F.vx * g.ux + F.vy * g.uy);
      const [a, b] = K.inner(g, 1.6 + Math.min(1.6, 0.25 * vu));
      let best = null;
      for (let k = 0; k <= 8; k++) {
        const t = k / 8, px = G.lerp(a[0], b[0], t), py = G.lerp(a[1], b[1], t);
        const d = Math.hypot(px - F.x, py - F.y) + (g2 ? Math.hypot(g2.x - px, g2.y - py) : 0);
        if (!best || d < best[0]) best = [d, px, py];
      }
      const dx = best[1] - F.x, dy = best[2] - F.y, l = Math.hypot(dx, dy);
      if (l > 0.8) return [best[1] + dx / l * 1.4, best[2] + dy / l * 1.4];
      const s = (F.x - g.x) * g.nx + (F.y - g.y) * g.ny, k = s > 0 ? -1 : s < 0 ? 1 : g.dir;
      return [best[1] + g.nx * k * 1.4, best[2] + g.ny * k * 1.4];
    }
    // the speed to fly at: as fast as the skill allows, but slow enough to brake (or turn) in time at the point ahead
    speed(d, sEnd) { return Math.min(this.v, Math.sqrt(sEnd * sEnd + 2 * this.A * Math.max(0, d))); }
    aim(px, py, s) {
      const F = this.R.F, dx = px - F.x, dy = py - F.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
      this.target[0] = px; this.target[1] = py;
      // no faster along the line than its climb and dive limits allow (else it keeps the sideways speed it has and
      // sweeps past the point)
      if (Math.abs(uy) > 0.05) s = Math.min(s, (uy < 0 ? 8 : 9) / Math.abs(uy));
      // (and against the sideways drift it has now, so it does not sweep past the point on a curve)
      const lat = Math.min(l, 6) / 6 * (F.vx * -uy + F.vy * ux) * this.lead;
      this.vel[0] = ux * s + uy * lat; this.vel[1] = uy * s - ux * lat; this.vmax = s;
    }
    plan() {
      const R = this.R, F = R.F, g = R.gate, A = this.A;
      this.landing = false;
      if (!this.vel) this.vel = [0, 0];
      if (!g) { this.mode = 'done'; this.aim(F.x, F.y + 2, 1); return; }
      this.planT -= S.DT;
      if (this.planT > 0 && R.next === this.planNext) return;
      this.planT = 0.1; this.planNext = R.next;
      const g2 = R.W.gates[g.i + 1];
      // straight at the gate when nothing is in the way: through its middle, at a speed it can still turn (or stop)
      // after it, towards the gate after that
      const [tx, ty] = this.through(g);
      if (this.clear(F.x, F.y, tx, ty, 1.9)) {
        this.mode = 'direct'; this.path = [];
        const dx = tx - F.x, dy = ty - F.y, dist = Math.hypot(dx, dy) || 1, ux = dx / dist, uy = dy / dist;
        let sEnd = Math.sqrt(2 * A * Math.max(0, this.rayFree(tx, ty, ux, uy, 30) - 2));
        if (g2) { const ex = g2.x - tx, ey = g2.y - ty, el = Math.hypot(ex, ey) || 1; sEnd = Math.min(sEnd, this.v * (0.4 + 0.6 * Math.max(0, (ux * ex + uy * ey) / el))); }
        let sp = Math.max(3, this.speed(dist - 1, sEnd));
        // it has to be between the tips when it reaches the gate's line: slow enough to get there sideways in time
        const [ia, ib] = K.inner(g, 1.6), lo = (ia[0] - g.x) * g.ux + (ia[1] - g.y) * g.uy, hi = (ib[0] - g.x) * g.ux + (ib[1] - g.y) * g.uy;
        const pu = (F.x - g.x) * g.ux + (F.y - g.y) * g.uy, vu = F.vx * g.ux + F.vy * g.uy;
        const D = pu < lo ? lo - pu : pu > hi ? pu - hi : 0;
        if (D > 0) {
          const vt = pu < lo ? vu : -vu, a = 0.7 * Math.min(4.4, this.acc), tn = (-vt + Math.sqrt(vt * vt + 2 * a * D)) / a;
          const dn = Math.abs((g.x - F.x) * g.nx + (g.y - F.y) * g.ny), cn = Math.abs(ux * g.nx + uy * g.ny);
          sp = Math.min(sp, Math.max(2, dn / tn / Math.max(0.3, cn)));
        }
        this.aim(tx, ty, sp);
        return;
      }
      const path = this.walk(g);
      this.path = path;
      this.mode = 'path';
      if (!path.length) { this.mode = 'lost'; this.aim(F.x, F.y + 3, 3); return; }
      // just bumped into something: first back out to open air (the middle of the nearest free cell)
      if (this.backT > 0) { this.mode = 'back'; const p = path[0], d = Math.hypot(p[0] - F.x, p[1] - F.y); this.aim(p[0], p[1], Math.min(3, d * 1.2)); return; }
      // the farthest point of the way in plain sight (within 18 m, with room for the sleigh's width)
      let k = 0;
      for (let q = 1; q < path.length; q++) {
        const p = path[q];
        if (Math.hypot(p[0] - F.x, p[1] - F.y) > 18) break;
        if (this.clear(F.x, F.y, p[0], p[1], 2.1)) k = q;
      }
      const p = path[k], d = Math.hypot(p[0] - F.x, p[1] - F.y);
      // how much the way bends after that point, and how much air there is beyond it
      const p2 = path[Math.min(path.length - 1, k + 4)];
      let sEnd = this.v;
      if (d > 0.5) {
        const ux = (p[0] - F.x) / d, uy = (p[1] - F.y) / d;
        if (p2 !== p) { const l = Math.hypot(p2[0] - p[0], p2[1] - p[1]) || 1; sEnd = this.v * (0.35 + 0.65 * Math.max(0, (ux * (p2[0] - p[0]) + uy * (p2[1] - p[1])) / l)); }
        sEnd = Math.min(sEnd, Math.sqrt(2 * A * Math.max(0, this.rayFree(p[0], p[1], ux, uy, 25) - 2)));
      }
      const N = this.N, [ci, cj] = N.cellOf(F.x, F.y), cc = ci >= 0 && cj >= 0 && ci < N.nx && cj < N.ny ? N.cost[cj * N.nx + ci] : 2;
      this.aim(p[0], p[1], Math.max(3, Math.min(this.speed(d, sEnd), cc > 1.5 || cc === 0 ? 6 : 99)));
    }
    act() {
      const R = this.R, F = R.F, P = S.P;
      if (F.dead) return [false, false];
      // stuck (the same gate for long without getting nearer on the way): give up and start from the last gate again
      const g = R.gate;
      if (g) {
        const N = this.N, [ci, cj] = N.cellOf(F.x, F.y), D = N.field(g.i);
        const fd = ci >= 0 && cj >= 0 && ci < N.nx && cj < N.ny && D[cj * N.nx + ci] < 1e9 ? D[cj * N.nx + ci] * 2 : Math.hypot(g.x - F.x, g.y - F.y);
        if (R.next !== this.lastNext) { this.lastNext = R.next; this.bestD = fd; this.stuckT = 0; }
        else if (fd < this.bestD - 1) { this.bestD = fd; this.stuckT = 0; }
        else this.stuckT += S.DT;
        if (this.stuckT > 12 && R.live && !R.hold) { this.stuckT = 0; this.bestD = 1e9; R.pending = 'stuck'; }
      }
      if (R.hold) return [true, true];
      // a knock in the air: back out for a moment
      this.backT = Math.max(0, (this.backT || 0) - S.DT);
      if (!F.landed && (F.impact > 0.4 || ((F.contactL || F.contactR) && R.next > 0))) { if (this.backT <= 0) this.planT = 0; this.backT = 0.5; }
      this.plan();
      // the same flying as the level bot's, with a racer's limits: faster climbs and dives, harder turns
      const vdx = this.vel[0], vdy = G.clamp(this.vel[1], -8, 9);
      let ax = (vdx - F.vx) * 2.2, ay = (vdy - F.vy) * 2.4;
      ax = G.clamp(ax, -this.acc, this.acc); ay = G.clamp(ay, -this.acc, Math.min(4.4, this.acc));
      const wx = F.wind, drag = P.drag + P.dragQ * Math.hypot(F.vx - wx, F.vy);
      const Fx = ax + (F.vx - wx) * drag, Fy = ay + P.g + F.vy * drag;
      const th0 = Math.atan2(-Fx, Fy), th = G.clamp(th0, -this.tilt, this.tilt);
      // when the tilt is at its limit, the height comes first: only as much thrust as the vertical part needs
      const need = th0 === th ? Math.hypot(Fx, Fy) : Math.max(0, Fy) / Math.cos(th);
      const Smag = G.clamp(need / (P.T * F.thinK || 1), 0, 2);
      const tq = 16 * (th - S.wrap(F.a)) - 3.2 * F.w + F.as.k * S.wrap(F.a);
      const Dd = G.clamp(tq / (P.T * P.d), -1, 1);
      const l = G.clamp((Smag - Dd) / 2, 0, 1), r = G.clamp((Smag + Dd) / 2, 0, 1);
      this.accL += l; this.accR += r;
      const L = this.accL >= 1, Rr = this.accR >= 1;
      if (L) this.accL -= 1; if (Rr) this.accR -= 1;
      return [L, Rr];
    }
  }
  K.GateBot = GateBot;
})();
