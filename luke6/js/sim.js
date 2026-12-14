'use strict';
/* SIM (pure logic, runs in node): the flight model and the rules.
   The sleigh is a rigid body in the play plane with two engines under it, one at each end. Each engine pushes along
   the sleigh's "up" at its own end, so one engine alone both lifts and turns the sleigh (left engine: it tips to the
   right and drifts right). A gyro pulls the sleigh back upright (its strength is the ASSIST setting; off = free
   rotation). Engines spool up and down in a few hundredths of a second, burn fuel, and lose thrust in thin air above
   the level's ceiling. Wind pushes on everything through air drag.
   Cargo hangs in a rope from the hook under the sleigh: a stiff spring that only pulls, so the load swings and tugs
   the sleigh (and turns it, since the hook is below the centre of mass). The sleigh touches the world with sample
   points (runners and hull) resolved with impulses (friction, a little bounce); the cargo is a circle.
   Mission = one level: deliveries (any order), pads to visit, the finish landing, the clock, crashes and respawns.
   Bot = a robot pilot that flies any level with the same two on/off engines (attract mode and the level tests). */
(function () {
  const G = window.G;
  const S = (G.SIM = {});
  S.DT = 1 / 240;
  S.P = { g: 6.2, T: 5.3, d: 1.05, I: 1.15, m: 1, drag: 0.05, dragQ: 0.012, burn: 0.5, up: 0.045, down: 0.07, hookY: -0.95, ropeK: 260, thin: 18 };
  S.ASSIST = { strong: { k: 15, c: 7.2 }, normal: { k: 9.5, c: 5.6 }, weak: { k: 4.5, c: 3.6 }, off: { k: 0, c: 0.55 } };
  // sample points of the sleigh in the body frame (x right/forward, y up): [x, y, kind] kind 0 = runner, 1 = hull
  S.PTS = [
    [-1.3, -0.86, 0], [-0.5, -0.88, 0], [0.5, -0.88, 0], [1.3, -0.86, 0], [1.75, -0.42, 0], [-1.55, -0.62, 0],
    [-1.35, 0.2, 1], [1.5, 0.1, 1], [-1.05, 0.85, 1], [0.15, 1.42, 1], [1.05, 0.55, 1], [0, -0.35, 1],
  ];
  S.FOOT = 0.88;
  // cargo kinds: mass (sleigh = 1), radius, rope length, drag area, how hard a knock it survives (m/s, 0 = any)
  S.CARGO = {
    gift: { m: 0.2, r: 0.45, L: 5.5, drag: 0.05, fragile: 0, name: 'PAKKE' },
    star: { m: 0.09, r: 0.5, L: 4.5, drag: 0.04, fragile: 7.5, name: 'STJERNA' },
    tree: { m: 0.55, r: 1.25, L: 8, drag: 0.3, fragile: 0, name: 'JULETREET' },
    crate: { m: 0.36, r: 0.75, L: 6, drag: 0.08, fragile: 0, name: 'KASSE' },
    pot: { m: 0.26, r: 0.48, L: 5, drag: 0.05, fragile: 6.5, name: 'GRYTA' },
  };
  const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  S.wrap = wrap;

  // ---------- geometry queries ----------
  // deepest penetration of point (x, y) into a convex polygon: depth > 0 inside, with the edge normal to push out
  function inside(P, x, y, out) {
    if (x < P.x0 || x > P.x1 || y < P.y0 || y > P.y1) return false;
    let best = -1e9, bi = -1;
    for (let i = 0; i < P.nx.length; i++) {
      const d = P.nx[i] * x + P.ny[i] * y - P.c[i];
      if (d > 0) return false;
      if (d > best) { best = d; bi = i; }
    }
    out.d = -best; out.nx = P.nx[bi]; out.ny = P.ny[bi]; out.P = P;
    return true;
  }
  // circle (x, y, r) against a convex polygon: penetration depth and normal
  function circleHit(P, x, y, r, out) {
    if (x + r < P.x0 || x - r > P.x1 || y + r < P.y0 || y - r > P.y1) return false;
    let best = -1e9, bi = -1;
    for (let i = 0; i < P.nx.length; i++) { const d = P.nx[i] * x + P.ny[i] * y - P.c[i]; if (d > best) { best = d; bi = i; } }
    if (best <= 0) { out.d = r - best; out.nx = P.nx[bi]; out.ny = P.ny[bi]; out.P = P; return true; }
    // outside: the closest point on the boundary
    let md = 1e9, cx = 0, cy = 0;
    const n = P.pts.length;
    for (let i = 0; i < n; i++) {
      const a = P.pts[i], b = P.pts[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1];
      const t = G.clamp(((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1), 0, 1);
      const px = a[0] + ex * t, py = a[1] + ey * t, d = (x - px) * (x - px) + (y - py) * (y - py);
      if (d < md) { md = d; cx = px; cy = py; }
    }
    const d = Math.sqrt(md);
    if (d >= r || d < 1e-6) return false;
    out.d = r - d; out.nx = (x - cx) / d; out.ny = (y - cy) / d; out.P = P;
    return true;
  }
  S.inside = inside; S.circleHit = circleHit;
  // first solid below (x, y) (for the shadow and the downwash): returns { y, tag } or null
  S.surfaceBelow = function (W, x, y, maxD) {
    let best = null;
    for (const P of W.cell(x)) {
      if (x < P.x0 || x > P.x1 || P.y0 > y) continue;
      // highest point of the polygon's top at x: scan edges facing up
      const n = P.pts.length;
      for (let i = 0; i < n; i++) {
        if (P.ny[i] <= 0.2) continue;
        const a = P.pts[i], b = P.pts[(i + 1) % n];
        const lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]);
        if (x < lo || x > hi || hi - lo < 1e-6) continue;
        const sy = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
        if (sy <= y + 0.05 && y - sy < (maxD || 60) && (!best || sy > best.y)) best = { y: sy, tag: P.tag, nx: P.nx[i], ny: P.ny[i] };
      }
    }
    const wy = W.waterY(x);
    if (wy != null && wy <= y && (!best || wy > best.y)) best = { y: wy, tag: 'water', nx: 0, ny: 1 };
    return best;
  };

  // ---------- the sleigh and its load ----------
  class Flight {
    constructor(W, o) {
      o = o || {};
      this.W = W; this.t = 0; this.events = [];
      this.setAssist(o.assist || 'normal');
      this.cargo = [];
      for (const id in W.cargo) { const c = W.cargo[id], sp = S.CARGO[c.kind]; this.cargo.push({ id, kind: c.kind, sp, zone: c.zone, tag: c.tag, hx: c.x, hy: c.y, x: c.x, y: c.y, vx: 0, vy: 0, a: 0, state: 'rest', still: 0, restT: 0, lostT: 0, fx: 0, fy: 0, touch: 0 }); }
      this.fuelMax = W.fuel; this.fuel = W.fuel;
      this.spawn(W.start.x, W.start.y);
    }
    setAssist(id) { this.assistId = id; this.as = S.ASSIST[id] || S.ASSIST.normal; }
    spawn(x, y) {
      Object.assign(this, { x, y, vx: 0, vy: 0, a: 0, w: 0, tl: 0, tr: 0, dmg: 0, dead: false, deadT: 0, cause: '', landT: 0, landed: null, landedPad: null, lastPad: null, hook: null, tension: 0,
        offT: 1, contactL: 0, contactR: 0, impact: 0, scrape: 0, thinK: 1, wind: 0, near: null, onPadT: 0, cLT: 0, cRT: 0, padT: 0, padId: null });
    }
    // world position of a body point
    wp(px, py, out) { const s = Math.sin(this.a), c = Math.cos(this.a); out[0] = this.x + px * c - py * s; out[1] = this.y + px * s + py * c; return out; }
    hookPos(out) { return this.wp(0, S.P.hookY, out); }
    step(L, R) {
      const P = S.P, W = this.W, dt = S.DT;
      this.t += dt;
      this.events.length = 0;
      if (this.dead) { this.deadT += dt; this.tl = this.tr = 0; for (const C of this.cargo) if (C.state === 'free') this.stepCargo(C, dt); return; }
      // engines
      const fuelOK = this.fuel > 0, kU = 1 - Math.exp(-dt / P.up), kD = 1 - Math.exp(-dt / P.down);
      const ql = L && fuelOK ? 1 : 0, qr = R && fuelOK ? 1 : 0;
      this.tl += (ql - this.tl) * (ql > this.tl ? kU : kD);
      this.tr += (qr - this.tr) * (qr > this.tr ? kU : kD);
      this.fuel = Math.max(0, this.fuel - (ql + qr) * P.burn * dt);
      this.thinK = this.y > W.top ? G.clamp(1 - (this.y - W.top) / P.thin, 0, 1) : 1;
      const T = P.T * this.thinK, s = Math.sin(this.a), c = Math.cos(this.a);
      let fx = (this.tl + this.tr) * T * -s, fy = (this.tl + this.tr) * T * c - P.g * P.m;
      // air (drag relative to the wind)
      const wx = this.wind = W.windAt(this.x, this.y, this.t);
      const rx = this.vx - wx, ry = this.vy, rs = Math.hypot(rx, ry), k = P.drag + P.dragQ * rs;
      fx -= rx * k; fy -= ry * k;
      // the level's ends push back softly
      if (this.x < W.x0) fx += (W.x0 - this.x) * 5 - this.vx * 1.5;
      if (this.x > W.x1) fx -= (this.x - W.x1) * 5 + this.vx * 1.5;
      let tq = (this.tr - this.tl) * T * P.d - this.as.k * wrap(this.a) - this.as.c * this.w;
      // the rope
      this.tension = 0;
      const H = this.hook;
      if (H) {
        H.fx = 0; H.fy = 0;
        const ox = -P.hookY * s, oy = P.hookY * c, hx = this.x + ox, hy = this.y + oy;
        const dx = H.x - hx, dy = H.y - hy, d = Math.hypot(dx, dy), Lr = H.sp.L + H.sp.r;
        if (d > Lr) {
          const nx = dx / d, ny = dy / d;
          const vhx = this.vx - this.w * oy, vhy = this.vy + this.w * ox;
          const vrel = (H.vx - vhx) * nx + (H.vy - vhy) * ny;
          const mr = H.sp.m / (1 + H.sp.m);
          const f = Math.max(0, P.ropeK * (d - Lr) + 2 * 0.7 * Math.sqrt(P.ropeK * mr) * vrel);
          fx += f * nx; fy += f * ny; tq += ox * f * ny - oy * f * nx;
          H.fx = -f * nx; H.fy = -f * ny;
          this.tension = f;
        }
      }
      // integrate
      this.vx += fx / P.m * dt; this.vy += fy / P.m * dt; this.w += tq / P.I * dt;
      this.x += this.vx * dt; this.y += this.vy * dt; this.a += this.w * dt;
      this.collide();
      for (const C of this.cargo) if (C.state === 'hooked' || C.state === 'free') this.stepCargo(C, dt);
      this.checkHook();
      if (!this.dead && W.inWater(this.x, this.y - 0.6)) this.crash('water');
      if (!this.dead && this.dmg >= 100) this.crash('wreck');
    }
    collide() {
      const W = this.W, hit = { d: 0, nx: 0, ny: 0, P: null }, wpt = [0, 0], P = S.P;
      let cl = 0, cr = 0, pad = null, imp = 0, scr = 0, hull = 0;
      for (let iter = 0; iter < 2; iter++) {
        for (const pt of S.PTS) {
          this.wp(pt[0], pt[1], wpt);
          const cell = W.cell(wpt[0]);
          for (const Q of cell) {
            if (!inside(Q, wpt[0], wpt[1], hit)) continue;
            const rx = wpt[0] - this.x, ry = wpt[1] - this.y, nx = hit.nx, ny = hit.ny;
            // push out (most of the depth)
            this.x += nx * hit.d * 0.9; this.y += ny * hit.d * 0.9;
            const vpx = this.vx - this.w * ry, vpy = this.vy + this.w * rx;
            const vn = vpx * nx + vpy * ny;
            if (vn < 0) {
              const runner = pt[2] === 0;
              const e = runner ? 0.08 : 0.25, mu = runner ? 0.18 : 0.6;
              const rn = rx * ny - ry * nx;
              const jn = -(1 + e) * vn / (1 / P.m + rn * rn / P.I);
              this.vx += jn * nx / P.m; this.vy += jn * ny / P.m; this.w += rn * jn / P.I;
              const tx = -ny, ty = nx, vt = (this.vx - this.w * ry) * tx + (this.vy + this.w * rx) * ty, rt = rx * ty - ry * tx;
              let jt = -vt / (1 / P.m + rt * rt / P.I);
              jt = G.clamp(jt, -mu * jn, mu * jn);
              this.vx += jt * tx / P.m; this.vy += jt * ty / P.m; this.w += rt * jt / P.I;
              if (iter === 0) {
                const sp = -vn;
                if (runner) {
                  imp = Math.max(imp, sp);
                  if (sp > 5.2) this.dmg += (sp - 5.2) * 16;
                } else {
                  hull = Math.max(hull, sp);
                  if (sp > 1.8) this.dmg += (sp - 1.8) * 13;
                  if (sp > 8.5) this.dmg = 999;
                }
                scr = Math.max(scr, Math.abs(vt));
              }
            }
            if (pt[2] === 0 && ny > 0.6) { if (pt[0] < 0) cl = 1; else cr = 1; if (Q.tag === 'pad') pad = Q.pad; }
            else if (pt[2] === 1 && Math.abs(wrap(this.a)) > 1.9) this.dmg = 999;
          }
        }
      }
      // (resting contact flickers from step to step: each end counts as touching for a moment after it last did)
      const dt = S.DT;
      this.cLT = cl ? 0.12 : Math.max(0, this.cLT - dt); this.cRT = cr ? 0.12 : Math.max(0, this.cRT - dt);
      if (pad) { this.padT = 0.15; this.padId = pad; } else this.padT = Math.max(0, this.padT - dt);
      cl = this.cLT > 0 ? 1 : 0; cr = this.cRT > 0 ? 1 : 0; pad = this.padT > 0 ? this.padId : null;
      this.contactL = cl; this.contactR = cr;
      if (imp > 0.6) this.events.push({ type: 'thud', v: imp });
      if (hull > 0.6) this.events.push({ type: 'bump', v: hull });
      this.impact = Math.max(imp, hull); this.scrape = cl || cr ? scr : 0;
      // landed: both ends of the runners on the same pad, (almost) still and level
      const touching = cl || cr;
      this.offT = touching ? 0 : this.offT + dt;
      const still = Math.hypot(this.vx, this.vy) < 0.5 && Math.abs(this.w) < 0.5 && Math.abs(wrap(this.a)) < 0.35;
      if (cl && cr && still && (!this.hook || this.hook.touch)) this.landT += dt; else this.landT = 0;
      if (pad && cl && cr) { this.onPadT += dt; this.landedPad = pad; } else if (this.offT > 0.15) { this.onPadT = 0; this.landedPad = null; }
      if (this.landT > 0.45 && !this.landed && pad) { this.landed = pad; this.lastPad = pad; if (this.W.pads[pad].fuel) this.lastFuelPad = pad; this.events.push({ type: 'land', pad }); }
      if (this.landed && this.offT > 0.2) { this.events.push({ type: 'liftoff', pad: this.landed }); this.landed = null; }
    }
    stepCargo(C, dt) {
      const P = S.P, W = this.W, sp = C.sp;
      const wx = W.windAt(C.x, C.y, this.t), rx = C.vx - wx, ry = C.vy, rs = Math.hypot(rx, ry);
      const k = sp.drag * (0.6 + rs * 0.4) + 0.01;
      let fx = -rx * k + (C.state === 'hooked' ? C.fx : 0), fy = -ry * k - P.g * sp.m + (C.state === 'hooked' ? C.fy : 0);
      C.vx += fx / sp.m * dt; C.vy += fy / sp.m * dt;
      C.x += C.vx * dt; C.y += C.vy * dt;
      // swing angle for the picture: the rope's direction (or spinning down when free)
      if (C.state === 'hooked') { const h = this.hookPos([0, 0]); C.a = Math.atan2(C.x - h[0], h[1] - C.y); } else C.a *= 0.995;
      const hit = { d: 0, nx: 0, ny: 0, P: null };
      let touch = 0, hard = 0;
      for (const Q of W.cell(C.x)) {
        if (!circleHit(Q, C.x, C.y, sp.r, hit)) continue;
        C.x += hit.nx * hit.d; C.y += hit.ny * hit.d;
        const vn = C.vx * hit.nx + C.vy * hit.ny;
        if (vn < 0) {
          hard = Math.max(hard, -vn);
          C.vx -= 1.25 * vn * hit.nx; C.vy -= 1.25 * vn * hit.ny;
          const tx = -hit.ny, ty = hit.nx, vt = C.vx * tx + C.vy * ty;
          const f = Math.min(Math.abs(vt), -vn * 0.6 + 0.02) * Math.sign(vt);
          C.vx -= f * tx; C.vy -= f * ty;
        }
        if (hit.ny > 0.5) touch = 1;
      }
      C.touch = touch;
      if (hard > 1.2) this.events.push({ type: 'cargoHit', id: C.id, v: hard });
      if (sp.fragile && hard > sp.fragile) this.loseCargo(C, 'broke');
      else if (W.inWater(C.x, C.y - sp.r * 0.5) || C.y < -60 || C.x < W.x0 - 80 || C.x > W.x1 + 80) this.loseCargo(C, 'water');
      // a free load that comes to rest stays where it is (it can be picked up again)
      if (C.state === 'free') { C.still = touch && Math.hypot(C.vx, C.vy) < 0.2 ? C.still + dt : 0; if (C.still > 0.8) { C.state = 'rest'; C.vx = C.vy = 0; } }
    }
    loseCargo(C, why) {
      if (this.hook === C) this.hook = null;
      C.state = 'lost'; C.lostT = 0; C.why = why;
      this.events.push({ type: 'lost', id: C.id, why, x: C.x, y: C.y });
    }
    checkHook() {
      // pick up: the hook passes close to a resting load
      this.near = null;
      if (this.hook || this.dead) return;
      const h = this.hookPos([0, 0]);
      for (const C of this.cargo) {
        if (C.state !== 'rest' && C.state !== 'free') continue;
        const d = Math.hypot(C.x - h[0], C.y + C.sp.r - h[1]);
        if (d < 7 && (!this.near || d < this.near.d)) this.near = { C, d };
        if (d < 2.2 && Math.hypot(this.vx, this.vy) < 6.5) {
          C.state = 'hooked'; this.hook = C; C.still = 0;
          this.events.push({ type: 'hook', id: C.id });
          break;
        }
      }
    }
    // let go of the load (it falls)
    release() { const C = this.hook; if (!C) return; this.hook = null; C.state = 'free'; C.still = 0; this.events.push({ type: 'release', id: C.id }); }
    crash(cause) {
      if (this.dead) return;
      this.dead = true; this.deadT = 0; this.cause = cause; this.tl = this.tr = 0;
      this.events.push({ type: 'crash', cause, x: this.x, y: this.y, vx: this.vx, vy: this.vy });
      // the load falls and is brought back to where it was picked up
      if (this.hook) { const C = this.hook; this.hook = null; C.state = 'free'; this.events.push({ type: 'release', id: C.id }); C.lostT = -0.6; C.state = 'lost'; C.why = 'crash'; }
    }
    // respawn on a pad (or where we started)
    respawnAt(pad) {
      const W = this.W, p = W.pads[pad] || W.pads.home;
      this.spawn(p.x, p.y + S.FOOT + 0.002);
      this.landed = p.id; this.lastPad = p.id; if (p.fuel) this.lastFuelPad = p.id; this.landT = 1; this.offT = 0; this.cLT = this.cRT = 0.12; this.padT = 0.15; this.padId = p.id;
    }
  }
  S.Flight = Flight;

  // ---------- a level being played: tasks, clock, respawns ----------
  class Mission {
    constructor(W, o) {
      o = o || {};
      this.W = W; this.F = new Flight(W, o);
      this.F.landed = 'home'; this.F.lastPad = 'home'; this.F.landT = 1;
      this.time = 0; this.started = false; this.done = false; this.crashes = 0; this.penalty = 0; this.events = [];
      this.visitI = 0; this.delivered = {}; this.nDeliver = this.F.cargo.filter((c) => c.zone).length; this.nDone = 0;
      this.fuelUsed = 0; this.stars = 0; this.starGot = W.stars.map(() => false); this.respawnT = 0; this.deliverT = {};
      this.maxDmg = 0; this.ticks = 0;
    }
    get cargoLeft() { return this.F.cargo.filter((c) => c.zone && c.state !== 'done'); }
    // what to do next: { kind: 'pickup' | 'deliver' | 'visit' | 'finish', ... }
    task() {
      const F = this.F;
      if (F.hook && F.hook.zone) return { kind: 'deliver', C: F.hook, Z: this.W.zones[F.hook.zone] };
      const left = this.cargoLeft.filter((c) => c.state !== 'lost');
      if (left.length) return { kind: 'pickup', list: left };
      if (this.cargoLeft.length) return { kind: 'wait' };
      if (this.visitI < this.W.visit.length) return { kind: 'visit', pad: this.W.pads[this.W.visit[this.visitI]] };
      return { kind: 'finish', pad: this.W.pads[this.W.finish] };
    }
    step(L, R) {
      const F = this.F, W = this.W, ev = this.events;
      ev.length = 0;
      if (this.done) { F.step(false, false); return; }
      if (!this.started && (L || R)) { this.started = true; ev.push({ type: 'start' }); }
      this.ticks++;
      if (this.started) this.time += S.DT;
      const f0 = F.fuel;
      F.step(L, R);
      this.fuelUsed += f0 - F.fuel;
      this.maxDmg = Math.max(this.maxDmg, Math.min(100, F.dmg));
      for (const e of F.events) ev.push(e);
      // refuel on a fuel pad
      if (F.landed && W.pads[F.landed].fuel && F.fuel < F.fuelMax) { F.fuel = Math.min(F.fuelMax, F.fuel + 30 * S.DT); if (!this.refuelling) ev.push({ type: 'refuel' }); this.refuelling = true; } else this.refuelling = false;
      // deliveries
      for (const C of F.cargo) {
        if (!C.zone || C.state === 'done' || C.state === 'lost' || C.state === 'rest') continue;
        const Z = W.zones[C.zone];
        if (!Z) continue;
        let ok = false;
        if (Z.kind === 'chimney') ok = Math.abs(C.x - Z.x) < Z.w / 2 + 0.2 && C.y < Z.y + C.sp.r + 0.7 && C.y > Z.y - 1.6 && C.vy < 1;
        else if (Z.kind === 'drop') { const inZ = Math.abs(C.x - Z.x) < Z.w / 2 + 0.3 && C.touch && C.y - C.sp.r < Z.y + 0.4 && C.y - C.sp.r > Z.y - 0.6; C.restT = inZ && Math.hypot(C.vx, C.vy) < 1 ? C.restT + S.DT : 0; ok = C.restT > 0.35; }
        else if (Z.kind === 'top') ok = Math.hypot(C.x - Z.x, C.y - C.sp.r * 0.6 - Z.y) < Z.w && Math.hypot(C.vx, C.vy) < 3;
        if (ok) {
          if (F.hook === C) F.hook = null;
          C.state = 'done'; C.dx = Z.x; C.dy = Z.y; this.nDone++; this.deliverT[C.id] = this.time;
          ev.push({ type: 'deliver', id: C.id, zone: Z.id, kind: Z.kind, x: Z.x, y: Z.y, tag: C.tag, left: this.nDeliver - this.nDone });
        }
      }
      // lost loads come back where they were
      for (const C of F.cargo) if (C.state === 'lost') { C.lostT += S.DT; if (C.lostT > 1.4) { C.state = 'rest'; C.x = C.hx; C.y = C.hy; C.vx = C.vy = 0; C.a = 0; ev.push({ type: 'back', id: C.id }); } }
      // hidden stars
      W.stars.forEach((st, i) => { if (!this.starGot[i] && Math.hypot(F.x - st.x, F.y + 0.2 - st.y) < 1.9) { this.starGot[i] = true; this.stars++; ev.push({ type: 'star', i, x: st.x, y: st.y }); } });
      // pads: visits in order, then the finish
      for (const e of F.events) {
        if (e.type !== 'land') continue;
        if (this.visitI < W.visit.length && e.pad === W.visit[this.visitI] && this.nDone >= this.nDeliver) { this.visitI++; ev.push({ type: 'visit', pad: e.pad, left: W.visit.length - this.visitI }); }
      }
      const landedNow = F.events.some((e) => e.type === 'land' && e.pad === W.finish);
      if (landedNow && this.nDone >= this.nDeliver && this.visitI >= W.visit.length && this.started && !F.hook) {
        this.done = true; ev.push({ type: 'done', time: this.total });
      }
      // an empty tank away from a fuel pad: after a moment the sleigh is towed back (like a crash, without the bang)
      if (F.fuel <= 0 && !F.dead && !(F.landed && W.pads[F.landed].fuel)) {
        this.emptyT = (this.emptyT || 0) + S.DT;
        if (this.emptyT > ((F.contactL || F.contactR) && Math.hypot(F.vx, F.vy) < 0.3 ? 1.5 : 7)) { this.emptyT = 0; F.crash('fuel'); }
      } else this.emptyT = 0;
      // crash -> back on the last pad after a moment
      if (F.dead) {
        this.respawnT += S.DT;
        if (this.respawnT > 2.2) {
          this.respawnT = 0; this.crashes++; this.penalty += 5;
          // back on the last pad landed on (an empty tank goes to the last pad with fuel); the tank is filled
          let pad = F.lastPad || 'home';
          if (F.cause === 'fuel' || !W.pads[pad]) pad = F.lastFuelPad || 'home';
          F.respawnAt(pad); F.fuel = F.fuelMax; ev.push({ type: 'respawn', pad });
        }
      }
    }
    get total() { return this.time + this.penalty; }
    medal() { const p = this.W.par; const t = this.total; return t <= p[0] ? 3 : t <= p[1] ? 2 : t <= p[2] ? 1 : 0; }
  }
  S.Mission = Mission;

  // ---------- the robot pilot ----------
  // Plans in three legs (climb to a safe height, cross, come down), steers with a PD loop to a wanted acceleration,
  // turns that into a tilt and a total thrust, and drives the two on/off engines by sigma-delta modulation.
  class Bot {
    constructor(M, o) { this.M = M; this.o = o || {}; this.accL = 0; this.accR = 0; this.mode = ''; this.target = [0, 0]; this.lastPick = null; this.off = 0; this.refuel = null; }
    plan() {
      const M = this.M, F = M.F, W = M.W, T = M.task(), P = S.P;
      const C = F.hook, hang = C ? C.sp.L + C.sp.r * 2 + 1.4 : 0;
      // the load's steady drift in the wind, relative to the sleigh (filtered)
      if (C && F.tension > 0.5) this.off += (F.x - C.x - this.off) * Math.min(1, S.DT / 2.5); else if (!C) this.off = 0;
      let gx = F.x, gy = F.y, kind = 'wait';
      // low on fuel (and nothing on the hook): land on the nearest fuel pad until the tank is full
      if (!C && !this.refuel && F.fuel < F.fuelMax * 0.45) { let best = null; for (const id in W.pads) { const p = W.pads[id]; if (p.fuel && (!best || Math.abs(p.x - F.x) < Math.abs(best.x - F.x))) best = p; } this.refuel = best; }
      if (this.refuel && (F.fuel >= F.fuelMax * 0.98 || C)) this.refuel = null;
      if (this.refuel) T.kind = 'refuel';
      if (T.kind === 'refuel') { gx = this.refuel.x; gy = this.refuel.y + S.FOOT; kind = 'land'; }
      else if (T.kind === 'deliver') {
        const Z = T.Z;
        gx = Z.x; gy = Z.y + C.sp.L + C.sp.r * (Z.kind === 'top' ? 1.2 : 2) + 1.5 + (Z.kind === 'chimney' ? 0.2 : 0);
        kind = 'deliver';
      } else if (T.kind === 'pickup') {
        let best = null;
        for (const q of T.list) { const d = Math.abs(q.x - F.x) + (q === this.lastPick ? -5 : 0); if (!best || d < best.d) best = { q, d }; }
        const q = best.q; this.lastPick = q;
        gx = q.x; gy = q.y + q.sp.r - P.hookY + 1.1; kind = 'pickup';
      } else if (T.kind === 'visit' || T.kind === 'finish') { gx = T.pad.x; gy = T.pad.y + S.FOOT; kind = 'land'; }
      else gy = F.y + 1;
      this.mode = kind;
      const dir = Math.sign(gx - F.x) || 1, dist = Math.abs(gx - F.x);
      let tx = gx, ty = gy, vmax = C ? 5.5 : 9, slow = false;
      const bumped = (F.contactL || F.contactR || F.impact > 0.5) && kind !== 'land';
      if (bumped && dist > 1.5) { tx = F.x; ty = F.y + 4; }
      else if (dist > 4) {
        // cruise: high enough over what lies ahead (and over the goal when it is near)
        const look = Math.min(dist + 4, 46);
        let cruise = W.topBetween(F.x - 4 * dir, F.x + dir * look) + 4.5 + hang;
        if (dist < 40) cruise = Math.max(cruise, gy, W.topBetween(gx - 4, gx + 4) + 4 + hang);
        if (F.y < cruise - 1.5) { tx = F.x + (Math.abs(F.vx) < 1 ? dir * 0.6 : 0); ty = cruise + 1; }
        else { tx = F.x + dir * Math.min(14, dist); ty = cruise; }
      } else if (kind === 'land') { ty = F.y > gy + 4 ? gy + 3 : gy - 0.6; slow = true; }
      else if (kind === 'deliver') {
        const Z = T.Z, ex = Z.x - C.x;
        tx = Z.x + this.off;
        const calm = Math.abs(ex) < (Z.kind === 'drop' ? 0.9 : 0.42) && Math.abs(C.vx - F.vx) < 0.7 && Math.abs(F.vx) < 0.8;
        ty = calm ? gy - 3.5 : gy;
        if (C.touch && Math.abs(ex) > Z.w / 2) ty = gy + 1.5;
        slow = true;
      } else if (kind === 'pickup') { ty = Math.abs(F.x - gx) < 0.6 ? gy - 1.4 : gy + 0.6; slow = true; }
      this.target[0] = tx; this.target[1] = ty; this.vmax = slow ? (kind === 'deliver' ? 2.2 : 1.8) : vmax; this.landing = kind === 'land' && dist <= 4;
    }
    act() {
      const M = this.M, F = M.F, P = S.P;
      if (F.dead || M.done) return [false, false];
      this.plan();
      const ex = this.target[0] - F.x, ey = this.target[1] - F.y;
      const vm = this.vmax;
      let vdx = G.clamp(ex * 0.9, -vm, vm), vdy = G.clamp(ey * 0.9, -Math.min(vm, 3.2), Math.min(vm + 1, 5));
      if (this.landing && Math.abs(ex) < 0.4 && ey < 0) vdy = Math.max(vdy, -1.1);
      let ax = (vdx - F.vx) * 1.8, ay = (vdy - F.vy) * 2.2;
      const C = F.hook;
      // damp the swing: move the hook the way the load is going
      if (C) ax += (C.vx - F.vx) * 0.7 + (C.x - F.x) * 0.25;
      ax = G.clamp(ax, -3.2, 3.2); ay = G.clamp(ay, -3.5, 3.5);
      const m = 1 + (C ? C.sp.m : 0);
      const wx = F.wind, drag = P.drag + P.dragQ * Math.abs(F.vx - wx);
      const Fx = ax * m + (F.vx - wx) * drag, Fy = (ay + P.g) * m;
      const th = G.clamp(Math.atan2(-Fx, Fy), -0.7, 0.7);
      const Smag = G.clamp(Math.hypot(Fx, Fy) / (P.T * F.thinK || 1), 0, 2);
      const tq = 16 * (th - S.wrap(F.a)) - 3.2 * F.w + F.as.k * S.wrap(F.a);
      const D = G.clamp(tq / (P.T * P.d), -1, 1);
      let l = G.clamp((Smag - D) / 2, 0, 1), r = G.clamp((Smag + D) / 2, 0, 1);
      if (this.landing && Math.abs(ex) < 0.8 && (F.landed || ((F.contactL || F.contactR) && Math.abs(F.vy) < 1.2))) { l = 0; r = 0; }
      this.accL += l; this.accR += r;
      const L = this.accL >= 1, R = this.accR >= 1;
      if (L) this.accL -= 1; if (R) this.accR -= 1;
      return [L, R];
    }
  }
  S.Bot = Bot;
})();
