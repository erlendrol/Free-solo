'use strict';
// NISSERENNET logic: course checks, then many CPU-only races per CPU level with invariants on every step
// (no NaN, no sleds inside each other, no passing through each other on the ground, every race finishes),
// pack spread, race length, gates, and how often each sled wins (each sled once per race, random seats/grid).
// usage: node luke3/tools/race_test.js [races per level=600] [levels=0,1,2]
const G = require('./load.js')();
const N = +process.argv[2] || 600;
const LEVELS = (process.argv[3] || '0,1,2').split(',').map(Number);
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('  FAIL ' + msg); } else console.log('  ok   ' + msg); };
const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const SL = G.SLED_ORDER;

// ---------- the course ----------
{
  let ice = 0, piles = 0, houses = 0, steps = 0, flat = 0, okWin = 0, allWin = 0, det = true;
  for (let n = 0; n < 200; n++) {
    const R = new G.Race({ seed: 500 + n, track: n % 4 });
    const T = R.t;
    if (T.gaps.length) det = false;
    ice += T.rocks.length; piles += T.piles.length; houses += T.houses.length; steps += T.cliffs.length;
    // every ice block can be cleared by every sled, from the slowest to a fast ride
    for (const k of T.rocks) {
      if (k.x0 > R.XF + 5) continue;
      for (const id of SL) {
        for (const v of [7.5, 12, 18]) {
          const R2 = new G.Race({ seed: 500 + n, track: n % 4, sleds: [id, id, id, id] });
          const rd = R2.riders[0];
          rd.mode = 'ground'; rd.s = v; R2.place(rd, k.x0 - 16);
          const bot = new G.RaceBot(R2, 0, 2);
          const w = bot.window(rd, R2.t.rocks.find((q2) => q2.id === k.id));
          allWin++; if (w) okWin++;
        }
      }
    }
    // the ground under the start line is plain snow and the finish is inside the course
    if (!(T.pieceAt(R.X0) && T.pieceAt(R.XF + 60))) flat++;
    const R3 = new G.Race({ seed: 500 + n, track: n % 4 });
    if (R3.t.pieces.length !== T.pieces.length || R3.t.rocks.length !== T.rocks.length) det = false;
  }
  console.log(`courses: 200 seeds, per race ${(ice / 200).toFixed(1)} ice blocks, ${(piles / 200).toFixed(1)} snow piles, ${(houses / 200).toFixed(1)} houses, ${(steps / 200).toFixed(1)} drops/walls`);
  check(det, 'courses are deterministic and have no ravines');
  check(flat === 0, 'start and finish lie on the course');
  check(okWin === allWin, `every ice block has a jump window for every sled at 7.5/12/18 m/s (${okWin}/${allWin})`);
}

// ---------- unit checks ----------
{
  // a heavy sled pushes a light one; the light one bouncing into the heavy one loses more
  const R = new G.Race({ seed: 7, track: 0, sleds: ['ratt', 'rumpe', 'kjelke', 'kjelke'] });
  R.start();
  const a = R.riders[0], b = R.riders[1];
  for (const r of R.riders.slice(2)) R.place(r, R.X0 - 60);
  a.mode = b.mode = 'ground';
  R.place(a, R.X0 + 30); R.place(b, R.X0 + 30 + (a.S.len + b.S.len) / 2 - 0.05);
  a.s = 16; b.s = 10; R.place(a, a.x); R.place(b, b.x);
  R.collide(1 / 240);
  check(b.s > 10.5 && a.s < 16, `heavy sled behind pushes the light one ahead (${a.s.toFixed(1)} / ${b.s.toFixed(1)} m/s)`);
  const R2 = new G.Race({ seed: 7, track: 0, sleds: ['rumpe', 'ratt', 'kjelke', 'kjelke'] });
  R2.start();
  const c = R2.riders[0], d = R2.riders[1];
  for (const r of R2.riders.slice(2)) R2.place(r, R2.X0 - 60);
  R2.place(c, R2.X0 + 30); R2.place(d, R2.X0 + 30 + (c.S.len + d.S.len) / 2 - 0.05);
  c.s = 16; d.s = 10; R2.place(c, c.x); R2.place(d, d.x);
  R2.collide(1 / 240);
  check(c.s < 12 && d.s < 13, `light sled behind bounces off the heavy one (${c.s.toFixed(1)} / ${d.s.toFixed(1)} m/s)`);
  // jumping over: a small sled in the air above a big one passes without a bump
  const R3 = new G.Race({ seed: 7, track: 0, sleds: ['rumpe', 'ratt', 'kjelke', 'kjelke'] });
  R3.start();
  const e = R3.riders[0], f = R3.riders[1];
  for (const r of R3.riders.slice(2)) R3.place(r, R3.X0 - 60);
  R3.place(f, R3.X0 + 30); f.s = 9; R3.place(f, f.x);
  R3.place(e, R3.X0 + 27); e.s = 15; R3.place(e, e.x);
  R3.press(0);
  let passed = false, bumps0 = e.bumps;
  for (let i = 0; i < 240 * 2; i++) { R3.step(1 / 240); if (e.x > f.x + 1) { passed = true; break; } }
  check(passed && e.bumps === bumps0, 'a RUMPEBRETT jumping over a RATTKJELKE gets past it without a bump');
  // the leader is held back a little, the ones behind helped
  const R4 = new G.Race({ seed: 7, track: 0 });
  R4.start();
  const ld = R4.lead();
  const lr = R4.riders[ld.seat], back = R4.riders.find((r) => r !== lr);
  check(R4.catchup(lr, ld) < 0 && R4.catchup(back, ld) >= 0, 'catch-up: leader slowed, the others helped');
  // no input at all: still everyone gets to the finish (tumbles and the rear edge keep them in the race)
  const R5 = new G.Race({ seed: 99, track: 2 });
  const bot = new G.RaceBot(R5, 3, 1);
  R5.start();
  let k = 0;
  while (!R5.over && k++ < 60 * 220) { bot.update(); R5.update(1 / 60); }
  const idle = R5.riders.slice(0, 3);
  check(R5.over && R5.order.length === 4, `a race with three riders who never press finishes (${R5.runT.toFixed(0)} s, idle crashes ${idle.map((r) => r.crashes).join('/')}, respawns ${idle.map((r) => r.respawns).join('/')})`);
}

// ---------- many races ----------
for (const level of LEVELS) {
  const t0 = Date.now();
  const win = {}, first = {}, gates = {}, crashes = {}, resp = {}, bumps = {}, stomps = {}, jumps = {};
  for (const s of SL) { win[s] = 0; first[s] = 0; gates[s] = 0; crashes[s] = 0; resp[s] = 0; bumps[s] = 0; stomps[s] = 0; jumps[s] = 0; }
  const durs = [], spreads = [];
  let nan = 0, overlap = 0, tunnel = 0, unfinished = 0, gatesTaken = 0, steps = 0;
  const rng = G.RNG(4242 + level);
  for (let n = 0; n < N; n++) {
    const perm = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    const grid = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [grid[i], grid[j]] = [grid[j], grid[i]]; }
    const R = new G.Race({ seed: 10000 * level + n, track: n % 4, sleds: perm.map((i) => SL[i]), grid, maxSpread: 32 });
    const bots = [0, 1, 2, 3].map((s) => new G.RaceBot(R, s, level));
    R.start();
    let frames = 0;
    const prev = R.riders.map((r) => ({ x: r.x, mode: r.mode, resp: r.respawns, cr: r.crashes }));
    while (!R.over && frames < 60 * 230) {
      for (const b of bots) b.update();
      // physics substeps one by one so every step is checked
      const sub = 4;
      for (let i = 0; i < sub && !R.over; i++) {
        R.step(1 / 240); steps++;
        const rs = R.riders;
        for (const r of rs) if (!Number.isFinite(r.x + r.y + r.vx + r.vy + r.s)) nan++;
        for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
          const A = rs[a], B = rs[b];
          if (A.mode === 'crash' || B.mode === 'crash') continue;
          const lo = A.x < B.x ? A : B, hi = lo === A ? B : A;
          const minD = (A.S.len + B.S.len) / 2;
          const vert = lo.y > hi.y - hi.S.hgt * 0.85 + 0.02 && hi.y > lo.y - lo.S.hgt * 0.85 + 0.02;
          if (hi.x - lo.x < minD - 0.06 && vert) overlap++;
          // order swap between two riders who were both on the ground the whole time = tunnelling
          const pa = prev[a], pb = prev[b];
          if (pa.mode === 'ground' && pb.mode === 'ground' && A.mode === 'ground' && B.mode === 'ground' && pa.resp === A.respawns && pb.resp === B.respawns && pa.cr === A.crashes && pb.cr === B.crashes) {
            if (Math.sign(pa.x - pb.x) * Math.sign(A.x - B.x) < 0 && Math.abs(A.x - B.x) > 0.05) tunnel++;
          }
        }
        for (let i2 = 0; i2 < 4; i2++) { const r = rs[i2]; prev[i2].x = r.x; prev[i2].mode = r.mode; prev[i2].resp = r.respawns; prev[i2].cr = r.crashes; }
      }
      frames++;
      if (frames % 30 === 0) {
        const xs = R.riders.filter((r) => r.mode !== 'crash' && !r.fin).map((r) => r.x);
        if (xs.length > 1) spreads.push(Math.max(...xs) - Math.min(...xs));
      }
    }
    if (!R.over || R.order.length !== 4) unfinished++;
    durs.push(R.runT);
    const st = R.standings();
    win[st[0].S.id]++;
    first[R.riders[R.order[0]].S.id]++;
    gatesTaken += R.gates.filter((g) => g.owner >= 0).length;
    for (const r of R.riders) { gates[r.S.id] += r.gatePts; crashes[r.S.id] += r.crashes; resp[r.S.id] += r.respawns; bumps[r.S.id] += r.bumps; stomps[r.S.id] += r.stomps; jumps[r.S.id] += r.jumps; }
  }
  const lv = G.RACE_LEVELS[level].name;
  console.log(`\n${N} CPU races at ${lv} (${((Date.now() - t0) / 1000).toFixed(0)} s, ${steps} checked steps)`);
  console.log(`  race length p10/p50/p90 ${q(durs, 0.1).toFixed(1)} / ${q(durs, 0.5).toFixed(1)} / ${q(durs, 0.9).toFixed(1)} s; pack spread p50/p95/max ${q(spreads, 0.5).toFixed(1)} / ${q(spreads, 0.95).toFixed(1)} / ${spreads.reduce((a, b) => Math.max(a, b), 0).toFixed(1)} m; gates taken ${(gatesTaken / N).toFixed(2)}/4`);
  for (const s of SL) {
    console.log(`  ${G.SLEDS[s].name.padEnd(11)} wins ${(100 * win[s] / N).toFixed(1).padStart(4)}%  first over the line ${(100 * first[s] / N).toFixed(1).padStart(4)}%  gates ${(gates[s] / N).toFixed(2)}  jumps ${(jumps[s] / N).toFixed(1)}  bumps ${(bumps[s] / N).toFixed(1)}  stomps ${(stomps[s] / N).toFixed(1)}  tumbles ${(crashes[s] / N).toFixed(2)}  rear-edge ${(resp[s] / N).toFixed(2)}`);
  }
  check(nan === 0, `${lv}: no NaN (${nan})`);
  check(unfinished === 0, `${lv}: every race finishes with all four placed (${unfinished} not)`);
  check(overlap === 0, `${lv}: no two sleds inside each other (${overlap} steps)`);
  check(tunnel === 0, `${lv}: nobody passes through a sled on the ground (${tunnel})`);
  check(q(durs, 0.5) >= 60 && q(durs, 0.5) <= 90, `${lv}: races take 60-90 s (p50 ${q(durs, 0.5).toFixed(1)} s)`);
  check(q(spreads, 0.5) < 20 && q(spreads, 0.95) < 32, `${lv}: the pack stays together (p50 ${q(spreads, 0.5).toFixed(1)} m, p95 ${q(spreads, 0.95).toFixed(1)} m)`);
  const rates = SL.map((s) => win[s] / N);
  check(rates.every((r) => r >= 0.17 && r <= 0.33), `${lv}: every sled wins 17-33 % (${rates.map((r) => (100 * r).toFixed(1)).join(' / ')})`);
}
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
