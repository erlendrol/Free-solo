'use strict';
// Node tests for CURLING: geometry, the friction and curl laws against real-world times and curl, the weight scale,
// sweeping, collisions (momentum, energy, angles, spin, chains), no NaN in chaos, the rules (hog, back, side lines,
// free guard zone, scoring, hammer, blank, extra end), determinism, ice reading, the CPU (shot choice in set
// situations, CPU vs CPU win rates per level) and the control-scheme comparison (motor-noise model).
// usage: node luke5/tools/curling_test.js [games=24] [sections: phys,rules,ai,ctrl,match]
const fs = require('fs'), path = require('path'), vm = require('vm');
function load() {
  const ctx = { console, Math, Date, JSON }; ctx.window = ctx; vm.createContext(ctx);
  const tools = __dirname, js = path.join(__dirname, '..', 'js');
  vm.runInContext(fs.readFileSync(path.join(js, 'lang.js'), 'utf8'), ctx, { filename: 'lang.js' });
  vm.runInContext(fs.readFileSync(path.join(tools, 'core-node.js'), 'utf8'), ctx, { filename: 'core-node.js' });
  for (const f of ['curling_sim.js', 'curling_ai.js']) vm.runInContext(fs.readFileSync(path.join(js, f), 'utf8'), ctx, { filename: f });
  return ctx.window.G;
}
const G = load(), C = G.CURL;
const GAMES = +(process.argv[2] || 24);
const SECTIONS = (process.argv[3] || 'phys,rules,ai,ctrl,match').split(',');
let fails = 0, oks = 0;
const ok = (c, msg) => { if (c) { oks++; console.log('  ok   ' + msg); } else { fails++; console.log('  FAIL ' + msg); } };
const f2 = (v) => (+v).toFixed(2), f3 = (v) => (+v).toFixed(3);
const finite = (v) => typeof v === 'number' && isFinite(v);
const q = (a, p) => { a = a.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * p))]; };

function solo(ice, shot, sweep) {
  const s = new C.Sim(ice);
  s.deliver(0, 0, shot);
  let tHog = null, tF = null, tTee = null, maxLat = 0;
  while (s.anyMoving() && s.t < 80) {
    if (sweep) s.sweep = sweep(s);
    s.step();
    if (tHog === null && s.y[0] >= C.NEAR_HOG) tHog = s.t;
    if (tF === null && s.y[0] >= C.HOG) tF = s.t;
    if (tTee === null && s.y[0] >= 0) tTee = s.t;
    maxLat = Math.max(maxLat, Math.abs(s.x[0]));
  }
  return { x: s.x[0], y: s.y[0], t: s.t, hh: tF != null && tHog != null ? tF - tHog : null, ht: s.t - (tHog || 0), rot: Math.abs(s.ang[0]) / (2 * Math.PI), xTee: null, state: s.state[0], s };
}
function wFor(y) { return (y - C.Y_MIN) / (C.Y_MAX - C.Y_MIN) * C.W_DRAW; }

if (SECTIONS.includes('phys')) {
  console.log('geometry');
  ok(Math.abs(C.HOG - C.NEAR_HOG - 21.945) < 0.01, `hog to hog ${f3(C.HOG - C.NEAR_HOG)} m (21.945)`);
  ok(Math.abs(C.END - C.START - 45.72) < 0.01, `sheet length ${f2(C.END - C.START)} m (45.72)`);
  ok(Math.abs(C.TEE - C.NEAR_TEE - 34.747) < 0.001, `tee to tee 34.747 m`);

  console.log('draw to the button (normal ice: T 24 s, curl 1.1 m)');
  const ice = new C.Ice({ T: 24, curl: 1.1 });
  const d = solo(ice, { v: C.wToV(wFor(0), ice), broom: 0, turn: 1 });
  ok(Math.abs(d.y) < 0.06, `w for the tee stops at y ${f3(d.y)} (|err| < 6 cm)`);
  ok(d.hh > 13.5 && d.hh < 15, `hog-to-hog ${f2(d.hh)} s (13.5..15, real ~14)`);
  ok(d.ht > 23 && d.ht < 25, `hog-to-tee ${f2(d.ht)} s (23..25)`);
  ok(d.x > 0.95 && d.x < 1.25, `in-turn curls right ${f2(d.x)} m (0.95..1.25)`);
  const dOut = solo(ice, { v: C.wToV(wFor(0), ice), broom: 0, turn: -1 });
  ok(Math.abs(dOut.x + d.x) < 0.01, `out-turn mirrors it (${f2(dOut.x)} m)`);
  ok(d.rot > 2 && d.rot < 3.6, `rotations on a draw ${f2(d.rot)} (2..3.6)`);
  // curl shape: most of the bend at the end
  {
    const s = new C.Sim(ice); s.deliver(0, 0, { v: C.wToV(wFor(0), ice), broom: 0, turn: 1 });
    let xHog = 0; while (s.anyMoving()) { s.step(); if (s.y[0] < C.HOG) xHog = s.x[0]; }
    ok(xHog / s.x[0] < 0.42, `curl before the far hog line ${Math.round(100 * xHog / s.x[0])} % of the total (the stone "falls" at the end)`);
  }
  for (const T of [22, 26]) for (const cu of [0.8, 1.5]) {
    const ic = new C.Ice({ T, curl: cu });
    const r = solo(ic, { v: C.wToV(wFor(0), ic), broom: 0, turn: 1 });
    ok(Math.abs(r.y) < 0.12 && Math.abs(r.ht - T) < 0.8 && Math.abs(r.x - cu) < 0.15, `ice T ${T} curl ${cu}: stop y ${f2(r.y)}, hog-to-tee ${f2(r.ht)} s, curl ${f2(r.x)} m`);
  }
  console.log('weight scale');
  let worst = 0;
  for (let y = -5.5; y <= 1.6; y += 0.5) { const r = solo(ice, { v: C.wToV(wFor(y), ice), broom: 0, turn: 1 }); worst = Math.max(worst, Math.abs(r.y - y)); }
  ok(worst < 0.08, `w -> stop y over the draw range: worst error ${f3(worst)} m`);
  ok(Math.abs(C.vToW(C.wToV(0.3, ice), ice) - 0.3) < 1e-6 && Math.abs(C.vToW(C.wToV(0.8, ice), ice) - 0.8) < 1e-6, 'w <-> v round trip');
  console.log('take-outs');
  for (const v of [2.6, 3.0, 3.6, 4.4]) {
    const s = new C.Sim(ice); s.deliver(0, 0, { v, broom: 0, turn: 1 });
    let tH = 0, tF = 0, xT = null;
    while (s.anyMoving() && s.state[0] === 1) { s.step(); if (!tH && s.y[0] >= C.NEAR_HOG) tH = s.t; if (!tF && s.y[0] >= C.HOG) tF = s.t; if (xT === null && s.y[0] >= 0) xT = s.x[0]; }
    ok(xT !== null && xT > 0 && xT < (v < 2.8 ? 0.4 : 0.2), `v ${v} m/s: hog-to-hog ${f2(tF - tH)} s, curl at the tee ${f2(xT)} m`);
  }
  console.log('sweeping');
  const v0 = C.wToV(wFor(-2.5), ice);
  const d25 = solo(ice, { v: v0, broom: 0, turn: 1 });
  const full = solo(ice, { v: v0, broom: 0, turn: 1 }, () => 1);
  const vT = C.wToV(wFor(0), ice);
  const late = solo(ice, { v: vT, broom: 0, turn: 1 }, (s) => (s.y[0] > C.HOG ? 1 : 0));
  const last = solo(ice, { v: vT, broom: 0, turn: 1 }, (s) => (s.y[0] > -3 ? 1 : 0));
  ok(full.y - d25.y > 2 && full.y - d25.y < 3.6, `full sweeping from the hand: +${f2(full.y - d25.y)} m (2..3.6)`);
  ok(late.y - d.y > 0.4 && late.y - d.y < 1.2, `draw to the tee, swept from the far hog line: +${f2(late.y - d.y)} m (0.4..1.2)`);
  ok(last.y - d.y > 0.15 && last.y - d.y < 0.6, `swept over the last 3 m: +${f2(last.y - d.y)} m`);
  ok(full.x < d25.x - 0.3, `full sweeping holds the line: curl ${f2(full.x)} m vs ${f2(d25.x)} m`);
  {
    // sweepers tire
    const sw = new C.Sweepers(); let tFull = 0;
    for (let t = 0; t < 20; t += 0.05) { if (sw.update(0.05, 1) > 0.6) tFull += 0.05; }
    ok(tFull > 7 && tFull < 15 && sw.st[0] < 0.1, `all-out sweeping above 60 %: ${f2(tFull)} s, stamina left ${f2(sw.st[0])}`);
  }
  console.log('collisions');
  {
    // head-on: shooter nearly stops, the target takes ~ (1+e)/2 of the speed
    const s = new C.Sim(ice); s.place(8, 1, 0, 0); s.deliver(0, 0, { v: 3, broom: 0, turn: 1 });
    s.w[0] = 0; ice.lam = ice.lam;
    let pre = null, post = null, ke0 = 0;
    while (s.anyMoving() && s.t < 30) {
      const before = [s.vx[0], s.vy[0], s.vx[8], s.vy[8]];
      const nev = s.events.length;
      s.step();
      if (s.events.length > nev && !pre) { pre = before; post = [s.vx[0], s.vy[0], s.vx[8], s.vy[8]]; }
    }
    const p0 = [pre[0] + pre[2], pre[1] + pre[3]], p1 = [post[0] + post[2], post[1] + post[3]];
    const k0 = pre[0] ** 2 + pre[1] ** 2 + pre[2] ** 2 + pre[3] ** 2, k1 = post[0] ** 2 + post[1] ** 2 + post[2] ** 2 + post[3] ** 2;
    ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / Math.hypot(p0[0], p0[1]) < 0.01, `momentum conserved at impact (${f3(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]))} m/s change)`);
    ok(k1 < k0 && k1 > k0 * 0.8, `kinetic energy after/before ${f3(k1 / k0)} (0.8..1; e = ${C.E})`);
    const vs = Math.hypot(post[0], post[1]), vt = Math.hypot(post[2], post[3]), vin = Math.hypot(pre[0], pre[1]);
    ok(vs / vin < 0.12 && Math.abs(vt / vin - (1 + C.E) / 2) < 0.05, `head-on: shooter keeps ${f2(vs / vin)}, target takes ${f2(vt / vin)} of the speed`);
    ok(s.state[8] !== 1, `the hit stone leaves the house (${s.state[8] === 2 || s.state[8] === 3 ? 'out' : 'in'})`);
  }
  {
    // half-ball cut: the two stones separate at roughly a right angle (a little less with e < 1)
    const s = new C.Sim(new C.Ice({ T: 24, curl: 0.001 })); s.place(8, 1, 0, 0);
    s.deliver(0, 0, { v: 2.6, broom: 0, turn: 1 }); s.x[0] = -C.R; s.w[0] = 0.0001;
    let done = false, ang = 0;
    while (s.anyMoving() && s.t < 20) { const n = s.events.length; s.step(); if (s.events.length > n && !done) { done = true; const a = Math.atan2(s.vx[0], s.vy[0]), b = Math.atan2(s.vx[8], s.vy[8]); ang = Math.abs(a - b) * 180 / Math.PI; } }
    ok(done && ang > 75 && ang < 92, `half-ball hit: stones part at ${f2(ang)} deg (75..92)`);
  }
  {
    // spin transfer: an off-centre hit sets the target spinning
    const s = new C.Sim(ice); s.place(8, 1, 0, 0); s.deliver(0, 0, { v: 3, broom: 0, turn: 1 }); s.x[0] = -0.12;
    while (s.anyMoving() && !s.events.length) s.step();
    ok(Math.abs(s.w[8]) > 0.05, `off-centre hit spins the target (w ${f2(s.w[8])} rad/s)`);
  }
  {
    // a chain: a stone frozen to another passes the hit on
    const s = new C.Sim(ice); s.place(8, 1, 0, 0); s.place(9, 1, 0, 2 * C.R + 0.001); s.deliver(0, 0, { v: 2.6, broom: 0, turn: 1 }); s.x[0] = 0; s.w[0] = 0;
    s.vx[0] = 0; s.y[0] = -6; s.vy[0] = 2.2;
    s.run(40);
    ok(s.y[9] > 1.0 && s.y[8] < s.y[9] && Math.abs(s.y[8]) < 1.2, `chain: the back stone flies (${f2(s.y[9])} m), the middle one stays near (${f2(s.y[8])} m)`);
  }
  {
    // no NaN, no overlaps in chaos: 400 random shots into a crowded house
    const r = G.RNG(5);
    let nan = 0, overlap = 0, maxT = 0, kept = 0;
    for (let k = 0; k < 400; k++) {
      const s = new C.Sim(C.randomIce(k + 1));
      for (let i = 1; i < 16; i++) {
        if (r() < 0.25) continue;
        for (let tries = 0; tries < 20; tries++) {
          const x = (r() - 0.5) * 3.4, y = -5 + r() * 6.5;
          let free = true; for (let j = 1; j < i; j++) if (s.state[j] === 1 && Math.hypot(s.x[j] - x, s.y[j] - y) < 2 * C.R + 0.002) free = false;
          if (free) { s.place(i, i < 8 ? 0 : 1, x, y); break; }
        }
      }
      s.deliver(0, 0, { v: 1.8 + r() * 2.8, broom: (r() - 0.5) * 3, turn: r() < 0.5 ? 1 : -1 });
      s.run(60);
      maxT = Math.max(maxT, s.t);
      for (let i = 0; i < 16; i++) { if (!finite(s.x[i]) || !finite(s.y[i]) || !finite(s.w[i])) nan++; }
      for (let i = 0; i < 16; i++) for (let j = i + 1; j < 16; j++) if (s.state[i] === 1 && s.state[j] === 1 && Math.hypot(s.x[i] - s.x[j], s.y[i] - s.y[j]) < 2 * C.R - 0.003) overlap++;
      kept++;
    }
    ok(nan === 0, `400 chaos shots: no NaN`);
    ok(overlap === 0, `no stones left overlapping (${overlap})`);
    ok(maxT < 45, `everything at rest within ${f2(maxT)} s`);
  }
  {
    // determinism
    const run = () => { const m = new C.Match({ seed: 7 }); m.deliver({ v: 2.0, broom: -0.8, turn: 1 }); m.sim.run(60); m.finishShot(); m.deliver({ v: 2.95, broom: -0.4, turn: -1 }); m.sim.run(60); return Array.from(m.sim.x).concat(Array.from(m.sim.y)).join(','); };
    ok(run() === run(), 'deterministic (same shots, same ice -> same result)');
  }
}

if (SECTIONS.includes('rules')) {
  console.log('rules');
  const ice = new C.Ice({ T: 24, curl: 1.1 });
  {
    const m = new C.Match({ seed: 3, ice, stones: 8, ends: 4, hammer: 1 });
    ok(m.team() === 0, 'the team without the hammer throws first');
    // hogged stone
    m.deliver({ v: C.wToV(wFor(-7.2), ice), broom: 0, turn: 1 }, [1, 1]); m.sim.run(60);
    const r = m.finishShot();
    ok(r.hog && m.sim.state[r.id] === 3, `a stone short of the hog line is removed (stopped at ${f2(m.sim.y[r.id])})`);
    ok(m.team() === 1, 'then the other team');
    // through the house
    m.deliver({ v: 3.2, broom: 0, turn: 1 }, [1, 1]); m.sim.run(60); const r2 = m.finishShot();
    ok(m.sim.state[r2.id] === 3, 'a stone over the back line is out');
    // side line
    m.deliver({ v: 2.2, broom: 2.4, turn: 1 }, [1, 1]); m.sim.run(60); const r3 = m.finishShot();
    ok(m.sim.state[r3.id] === 3, 'a stone that touches the side line is out');
  }
  {
    // free guard zone: an opponent guard taken out by the 3rd stone -> restored, shooter removed
    const m = new C.Match({ seed: 4, ice, stones: 8, hammer: 1 });
    m.deliver({ v: C.wToV(wFor(-3.6), ice), broom: -1.05, turn: 1 }, [1, 1]); m.sim.run(60); m.finishShot();   // team 0 guard
    const gid = 0, gy = m.sim.y[gid], gx = m.sim.x[gid];
    ok(m.sim.inFGZ(gid), `guard in the free guard zone (${f2(gx)}, ${f2(gy)})`);
    const P = new C.Paths(ice);
    const b = P.aimThrough(3.4, 1, gx, gy);
    m.deliver({ v: 3.4, broom: b, turn: 1 }, [1, 1]); m.sim.run(60); const r = m.finishShot();
    ok(r.fgz && m.sim.state[gid] === 1 && Math.abs(m.sim.x[gid] - gx) < 1e-9 && m.sim.state[r.id] === 3, 'free guard zone: the guard is put back, the shooter removed');
    // after the FGZ stones, the same hit is legal
    const m2 = new C.Match({ seed: 4, ice, stones: 8, hammer: 1 });
    m2.n = m2.fgzN; // as if 5 stones were thrown
    m2.sim.place(0, 0, gx, gy);
    const t = m2.team();
    m2.sim.place(t === 0 ? 15 : 7, 1 - t, gx, gy);   // an opponent guard at the same place
    m2.sim.state[t === 0 ? 0 : 0] = m2.sim.state[0];
    m2.deliver({ v: 3.4, broom: b, turn: 1 }, [1, 1]); m2.sim.run(60); const r2 = m2.finishShot();
    ok(!r2.fgz, 'after the free guard zone stones a guard may be removed');
  }
  {
    // scoring, hammer, blank, extra end
    const m = new C.Match({ seed: 5, ice, stones: 2, ends: 2, hammer: 1 });
    // end 1: team 1 (hammer) scores 1 -> hammer to team 0
    m.sim.place(0, 0, 0.9, 0.3); m.sim.place(8, 1, 0.1, 0.1); m.n = 4;
    let r = m.scoreEnd();
    ok(r.team === 1 && r.pts === 1 && m.hammer === 0 && m.score[1] === 1, 'end 1: closest stone scores, the scorer loses the hammer');
    // end 2: blank -> tied? no: 0-1, no stones -> blank keeps hammer, match over (team 1 wins)
    m.n = 4; r = m.scoreEnd();
    ok(r.over && m.winner() === 1 && m.endPts[1][0] === 0 && m.endPts[1][1] === 0, 'blank end, the match is over 0-1');
    const m2 = new C.Match({ seed: 6, ice, stones: 2, ends: 1, hammer: 0 });
    m2.n = 4; const r2 = m2.scoreEnd();
    ok(r2.extra && !m2.over && m2.ends === 2 && m2.hammer === 0, 'a tie after the last end -> an extra end (blank keeps the hammer)');
    // counting two
    const m3 = new C.Match({ seed: 7, ice, stones: 8 });
    m3.sim.place(0, 0, 0, 0.2); m3.sim.place(1, 0, 0.5, -0.4); m3.sim.place(8, 1, 1.0, 0.6); m3.sim.place(2, 0, 1.6, 0.8); m3.sim.place(9, 1, 0, 1.95);
    const c = m3.sim.count();
    ok(c.team === 0 && c.n === 2, `count: two for the closer team (${c.n})`);
    m3.sim.place(10, 1, 0, C.HOUSE + C.R + 0.01);
    ok(!m3.sim.inHouse(10) && m3.sim.inHouse(9), 'a stone counts while any part of it touches the house');
  }
  {
    // save/load
    const m = new C.Match({ seed: 9, ends: 6, stones: 6 });
    m.sim.place(0, 0, 0.3, 0.2); m.sim.place(8, 1, -0.4, 0.5); m.n = 3; m.score = [2, 1]; m.end = 2; m.endPts = [[2, 0], [0, 1]];
    const L = C.Match.load(JSON.parse(JSON.stringify(m.save())));
    ok(L && L.score[0] === 2 && L.n === 3 && L.sim.state[8] === 1 && Math.abs(L.sim.x[8] + 0.4) < 1e-6 && L.per === 6 && L.ice.T === m.ice.T, 'save -> load keeps the match');
    ok(C.Match.load({ junk: 1 }) === null && C.Match.load(null) === null, 'broken saves are refused');
  }
}

if (SECTIONS.includes('ai')) {
  console.log('ice reading');
  {
    const truth = new C.Ice({ T: 23, curl: 1.35, asym: 0.1, fall: 0, map: 0, noise: 0, seed: 3 });
    const announced = truth.nominal(); announced.T = 24; const ann = new C.Ice({ T: 24, curl: 1.1 });
    const rd = new C.Reader(ann, 0.6);
    const err0 = [];
    const errs = [];
    for (let k = 0; k < 8; k++) {
      const turn = k % 2 ? 1 : -1;
      const P = new C.Paths(rd.model());
      const sh = P.drawTo(0, 0, turn);
      const s = new C.Sim(truth); s.deliver(0, 0, sh); s.run(60);
      const e = Math.hypot(s.x[0], s.y[0]);
      (k < 2 ? err0 : errs).push(e);
      rd.learn(sh, null, s.x[0], s.y[0]);
    }
    ok(Math.max(...errs.slice(-2)) < 0.25 && err0[0] > 0.5, `the reader learns the ice: first draws miss by ${err0.map(f2).join(', ')} m, the last two by ${errs.slice(-2).map(f2).join(', ')} m`);
    ok(rd.kl[1] > rd.kl[0], `it finds the turn that curls more (in ${f2(rd.kl[1])} vs out ${f2(rd.kl[0])})`);
  }
  console.log('paths and solving');
  {
    const ice = new C.Ice({ T: 24, curl: 1.1 });
    const t0 = Date.now(); const P = new C.Paths(ice); const ms = Date.now() - t0;
    ok(ms < 1500, `path tables for both turns in ${ms} ms (${C.PLAN_SPEEDS.length} speeds)`);
    let worst = 0;
    for (const [tx, ty] of [[0, 0], [0.8, -0.9], [-1.2, 0.5], [0.3, -4], [-0.9, 1.2]]) for (const t of [1, -1]) {
      const sh = P.drawTo(tx, ty, t); const r = solo(ice, sh); worst = Math.max(worst, Math.hypot(r.x - tx, r.y - ty));
    }
    ok(worst < 0.1, `drawTo hits its targets within ${f3(worst)} m`);
    // a hit through a point
    const b = P.aimThrough(3, 1, 0.5, -0.2);
    const s = new C.Sim(ice); s.place(8, 1, 0.5, -0.2); s.deliver(0, 0, { v: 3, broom: b, turn: 1 }); s.run(30);
    ok(s.state[8] !== 1, 'aimThrough: a take-out removes the target');
    // fast evaluation agrees with the full simulation
    let dmax = 0;
    for (let k = 0; k < 20; k++) {
      const r = G.RNG(k + 3);
      const base = new C.Sim(ice);
      for (let i = 1; i < 6; i++) base.place(i + 7, 1, (r() - 0.5) * 2.4, -2 + r() * 3.2);
      const shot = k % 2 ? P.drawTo((r() - 0.5) * 2, (r() - 0.5) * 2, 1) : { v: 2.8, broom: P.aimThrough(2.8, -1, base.x[8], base.y[8]), turn: -1 };
      const A = base.clone(); A.deliver(0, 0, shot); A.run(60);
      const B = base.clone(); C.fastDeliver(B, P, 0, 0, shot); B.active = -1; while (B.anyMoving()) B.step();
      for (let i = 0; i < 16; i++) if (A.state[i] === 1 && B.state[i] === 1) dmax = Math.max(dmax, Math.hypot(A.x[i] - B.x[i], A.y[i] - B.y[i]));
    }
    ok(dmax < 0.25, `fast evaluation vs full simulation: largest stone difference ${f3(dmax)} m`);
  }
  console.log('win probability');
  ok(C.winProb(1, 0, 0) === 1 && C.winProb(-1, 0, 1) === 0, 'win prob at the end');
  ok(C.winProb(0, 4, 1) > 0.55 && C.winProb(0, 4, 1) < 0.75, `tied with hammer, 4 ends left: ${f2(C.winProb(0, 4, 1))}`);
  ok(C.winProb(2, 1, 0) > C.winProb(1, 1, 0) && C.winProb(1, 1, 1) > C.winProb(1, 1, 0), 'more points / the hammer help');
  ok(C.winProb(0, 1, 1) > C.winProb(1, 1, 0), `blank vs take one with the hammer, tied, two ends left: ${f2(C.winProb(0, 1, 1))} vs ${f2(C.winProb(1, 1, 0))} (why teams blank ends)`);
  console.log('CPU shot choice (vanskelig)');
  const mk = (stones, n, hammer, score, end, ends) => {
    const m = new C.Match({ seed: 11, ice: new C.Ice({ T: 24, curl: 1.1 }), stones: 8, ends: ends || 6, hammer: hammer == null ? 1 : hammer });
    m.n = n; m.score = score || [0, 0]; m.end = end || 0;
    for (const [i, x, y] of stones) m.sim.place(i, i < 8 ? 0 : 1, x, y);
    return m;
  };
  const choose = (m, lvl) => { const sk = new C.Skip(lvl || 'vanskelig', m.ice, 3); const t0 = Date.now(); const p = sk.plan_(m); p.ms = Date.now() - t0; return p; };
  {
    // opponent shot stone, open, mid end -> remove it (or out-count it)
    const m = mk([[8, 0.2, 0.1]], 6, 1);           // team 0 throws (n even, hammer team 1), team 1 sits on the button
    const p = choose(m);
    ok(['hit', 'roll', 'double', 'tap', 'peel', 'freeze', 'draw'].includes(p.type) && (p.type !== 'draw' || Math.hypot(p.tx, p.ty) < 0.3), `opponent on the button, open: ${p.type} (${p.cands} candidates, ${p.ms} ms)`);
    const m2 = mk([[8, 0.2, 0.1], [9, 0.1, -3.4]], 6, 1);
    const p2 = choose(m2);
    ok(p2.type !== 'hit' || Math.abs(p2.shot.broom) > 0.15, `opponent on the button behind a centre guard: ${p2.type}`);
  }
  {
    // first stone of an end without the hammer: a centre guard or a draw to the top of the house
    const m = mk([], 0, 1);
    const p = choose(m);
    ok(p.type === 'guard' || p.type === 'draw', `first stone without the hammer: ${p.type} at (${f2(p.tx)}, ${f2(p.ty)})`);
  }
  {
    // last stone, tied, last end, with hammer, house empty: draw for the win
    const m = mk([], 15, 0, [3, 3], 5, 6);
    const p = choose(m);
    ok(p.type === 'draw' && Math.hypot(p.tx, p.ty) < 1.5, `last stone, tied, last end, empty house: ${p.type} to (${f2(p.tx)}, ${f2(p.ty)})`);
  }
  {
    // last stone with hammer, one up... down one in the last end with an opponent stone on the button: must hit
    const m = mk([[8, 0.05, 0.05], [9, 0.9, 1.2]], 15, 0, [3, 4], 5, 6);
    const p = choose(m);
    ok(['hit', 'roll', 'double', 'tap', 'peel', 'freeze', 'draw'].includes(p.type), `last stone, down 1, opponent on the button: ${p.type}`);
  }
  {
    // two opponent stones close together in the house: a double is on the menu
    const m = mk([[0, -0.25, -0.2], [1, 0.35, 0.6]], 9, 1);
    const sk = new C.Skip('vanskelig', m.ice, 3); sk.ensurePaths();
    const c = sk.candidates(m);
    ok(c.some((x) => x.type === 'double') && c.some((x) => x.type === 'roll') && c.some((x) => x.type === 'freeze'), `candidates include doubles, hit-and-rolls and freezes (${c.length})`);
    const types = {}; c.forEach((x) => { types[x.type] = (types[x.type] || 0) + 1; });
    console.log('       ' + JSON.stringify(types));
  }
  {
    // time per decision
    const m = mk([[8, 0.2, 0.1], [9, -0.6, 0.8], [0, 0.4, -0.7], [1, -0.2, -3.2], [10, 0.6, -3.8]], 7, 1);
    const p = choose(m);
    ok(p.ms < 2500, `decision time in a busy house: ${p.ms} ms (${p.cands} candidates, chose ${p.type})`);
  }
}

// a CPU vs CPU match (true ice with patches and noise); returns the result
function cpuMatch(lvA, lvB, seed, ends, stones) {
  const m = new C.Match({ seed, ends: ends || 4, stones: stones || 6, hammer: seed % 2 });
  const sk = [new C.Skip(lvA, m.ice, seed), new C.Skip(lvB, m.ice, seed + 1000)];
  const rng = G.RNG(seed * 3 + 1);
  const stats = { shots: 0, nan: 0, types: {} };
  while (!m.over) {
    const team = m.team(), S = sk[team];
    S.ensurePaths();
    const plan = S.plan_(m);
    stats.types[plan.type] = (stats.types[plan.type] || 0) + 1;
    const shot = S.execute(rng);
    const id = m.deliver(shot);
    const target = plan.type === 'draw' || plan.type === 'guard' || plan.type === 'around' || plan.type === 'freeze' ? { x: plan.tx, y: plan.ty } : null;
    const sws = new C.Sweepers(); const rec = [];
    let k = 0, call = 0;
    while (m.sim.anyMoving() && m.sim.t < 70) {
      if (k % 48 === 0) call = S.sweepCall(m.sim, id, target, rng);
      const e = sws.update(C.STEP, call);
      m.sim.sweep = e; rec.push(e);
      m.sim.step(); k++;
    }
    m.sim.sweep = 0;
    const touched = m.sim.hit[id];
    const res = m.finishShot();
    if (!touched && m.sim.state[id] === 1) { for (const s of sk) s.reader.learn(shot, rec, m.sim.x[id], m.sim.y[id]); }
    for (let i = 0; i < 16; i++) if (!finite(m.sim.x[i])) stats.nan++;
    stats.shots++;
    if (m.endDone()) m.scoreEnd();
  }
  return { winner: m.winner(), score: m.score.slice(), stats, ends: m.endPts.length };
}

if (SECTIONS.includes('match')) {
  console.log(`CPU vs CPU (${GAMES} games per pairing, 4 ends, 6 stones per team, random ice)`);
  const pair = (a, b) => {
    let wa = 0, nan = 0, pts = [0, 0], t0 = Date.now(), types = {};
    for (let g = 0; g < GAMES; g++) {
      // alternate who is team 0 so the hammer is fair
      const flip = g % 2;
      const r = cpuMatch(flip ? b : a, flip ? a : b, 100 + g, 4, 6);
      const aw = flip ? r.winner === 1 : r.winner === 0;
      if (aw) wa++;
      nan += r.stats.nan;
      pts[0] += flip ? r.score[1] : r.score[0]; pts[1] += flip ? r.score[0] : r.score[1];
      for (const k in r.stats.types) types[k] = (types[k] || 0) + r.stats.types[k];
    }
    console.log(`       ${a} vs ${b}: ${a} wins ${wa}/${GAMES}, points ${pts[0]}-${pts[1]}, ${((Date.now() - t0) / GAMES / 1000).toFixed(1)} s per game, shots ${JSON.stringify(types)}`);
    return { wa, nan, pts };
  };
  const hm = pair('vanskelig', 'middels'), me = pair('middels', 'lett'), he = pair('vanskelig', 'lett');
  ok(hm.nan + me.nan + he.nan === 0, 'no NaN in CPU matches');
  ok(hm.wa / GAMES > 0.55, `vanskelig beats middels ${Math.round(100 * hm.wa / GAMES)} %`);
  ok(me.wa / GAMES > 0.6, `middels beats lett ${Math.round(100 * me.wa / GAMES)} %`);
  ok(he.wa / GAMES > 0.75, `vanskelig beats lett ${Math.round(100 * he.wa / GAMES)} %`);
}

if (SECTIONS.includes('ctrl')) {
  // Control-scheme comparison with a motor-noise model of a finger on a 1280x690 tablet (~52 px per cm):
  // holding a drag with visual feedback: sigma 4 px per axis; release jitter 6 px (raw) or 1.5 px (the position
  // 60 ms before lift-off, as SIKTE uses); a flick's speed: 12 % CV. The ice is the true ice (patches + noise),
  // the player aims with the assist's model (read ice). Draw: stop within 0.6 m of the button (inside the 4-foot
  // + a stone); take-out: the target on the tee is removed.
  console.log('control schemes (motor-noise model, 300 throws each)');
  const ice = C.randomIce(42), rd = new C.Reader(ice.nominal(), 0.5);
  for (let k = 0; k < 6; k++) rd.kc = rd.kc; // (a fresh reader: the announced ice)
  const P = new C.Paths(rd.model());
  const r = G.RNG(77);
  const g = () => { let s = 0; for (let i = 0; i < 4; i++) s += r(); return (s - 2) * 1.7320508; };
  const schemes = {
    // SIKTE: vertical = where it stops (20 px per m), horizontal = the broom (0.6 cm per px); turn on a button
    SIKTE: (target) => ({ dy: (4 * g() + 1.5 * g()) / 20, db: (4 * g() + 1.5 * g()) * 0.006 }),
    // SLYNGE: the pull's angle is the line and its length is the speed (200 px for a draw, 320 for a hit)
    SLYNGE: (target, hit) => { const L = hit ? 320 : 200; const e = 4 * g() + 6 * g(); return { dv: (4 * g() + 6 * g()) / L, db: 2.4 * e / L }; },
    // SVEIP: the flick's speed is the weight, its direction the line
    SVEIP: (target, hit) => ({ dv: 0.12 * g() * 0.5, db: 0.08 * g() + 0.12 * g() }),
  };
  for (const name in schemes) {
    let draws = 0, hits = 0;
    const errs = [];
    for (let k = 0; k < 300; k++) {
      const turn = k % 2 ? 1 : -1;
      const n = schemes[name](0, false);
      const sh = P.drawTo(0, 0, turn);
      const ideal = C.distForV(sh.v, P.ice);
      if (n.dy != null) sh.v = C.vForDist(ideal + n.dy, P.ice); else sh.v *= 1 + n.dv;
      sh.broom += n.db;
      const s = new C.Sim(ice); s.deliver(0, 0, sh, ice.throwNoise(r)); s.run(60);
      const e = s.state[0] === 1 ? Math.hypot(s.x[0], s.y[0]) : 9;
      errs.push(e); if (e < 0.6) draws++;
      const n2 = schemes[name](0, true);
      const v = 2.9, b = P.aimThrough(v, turn, 0, 0);
      const s2 = new C.Sim(ice); s2.place(8, 1, 0, 0);
      s2.deliver(0, 0, { v: n2.dy != null ? v * (1 + n2.dy / 30) : v * (1 + n2.dv), broom: b + n2.db, turn }, ice.throwNoise(r)); s2.run(40);
      if (s2.state[8] !== 1) hits++;
    }
    console.log(`       ${name.padEnd(7)} draws in the 4-foot ${Math.round(draws / 3)} %, median miss ${f2(q(errs, 0.5))} m; take-outs ${Math.round(hits / 3)} %`);
    schemes[name].res = [draws, hits];
  }
  ok(schemes.SIKTE.res[0] > schemes.SLYNGE.res[0] && schemes.SIKTE.res[0] > schemes.SVEIP.res[0], 'SIKTE gives the most precise draws');
  // turn by a flick at release: accidental flips from release jitter (lateral finger speed ~N(0, 90 px/s), threshold 250 px/s)
  let acc = 0; for (let k = 0; k < 10000; k++) if (Math.abs(90 * g()) > 250) acc++;
  console.log(`       turn by release flick: ${(acc / 100).toFixed(2)} % accidental flips per throw; turn button: 0 %, one extra tap when changing`);
  // the full help line: worked out on the real ice of the night, so only the throw-to-throw noise lies between it and
  // where the stone stops (C.THROW_SIG is the ellipse drawn round its stop). The skip's first reading of the ice (half
  // help, and full help before) is further off.
  {
    const run = (ic, shot, noise) => { const s = new C.Sim(ic); s.deliver(0, 0, shot, noise); let n = 0; while (s.anyMoving() && n < 20000) { s.step(1 / 120); n++; } return s; };
    const dA = [], dS = [], mA = [];
    for (let seed = 1; seed <= 120; seed++) {
      const ic = C.randomIce(seed), rr = G.RNG(seed * 5 + 3), model = new C.Reader(ic.nominal(), 0.5).model();
      for (const turn of [-1, 1]) for (const dy of [-1.8, 0, 1.2]) {
        const v = C.vForDist(-C.REL_Y + dy, ic), b = run(ic, { v, broom: 0, turn }), shot = { v, broom: G.clamp(-b.x[0] * 1.02, -2.2, 2.2), turn };
        const p = run(ic, shot), t = run(ic, shot, ic.throwNoise(rr)), m = run(model, shot);
        dA.push(t.y[0] - p.y[0]); dS.push(t.x[0] - p.x[0]); mA.push(Math.abs(t.y[0] - m.y[0]));
      }
    }
    const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length), med = q(dA.map(Math.abs), 0.5);
    ok(Math.abs(rms(dA) / C.THROW_SIG[0] - 1) < 0.2 && Math.abs(rms(dS) / C.THROW_SIG[1] - 1) < 0.25, `full help line on the real ice: the stops spread ${f2(rms(dA))} m along and ${f2(rms(dS))} m sideways round its stop (the ellipse: ${C.THROW_SIG.join(' / ')} m)`);
    ok(med < 0.2 && med < q(mA, 0.5) * 0.6, `... median miss ${f2(med)} m (the same throws against the skip's first reading of the ice: ${f2(q(mA, 0.5))} m)`);
  }
}

console.log(fails ? `\n${fails} FAILED, ${oks} ok` : `\nALL OK (${oks})`);
process.exit(fails ? 1 : 0);
