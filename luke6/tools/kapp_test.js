'use strict';
// KAPPFLYGING: every course is checked (the gates are in free air, inside the level, below the thin air) and flown by
// the robot pilot at each skill from each start place; it has to finish, with few crashes. Also a gate is only
// counted in order, and a crash puts the sleigh back at the last gate, waiting until it gives gas.
// usage: node luke6/tools/kapp_test.js [course ids...]
const load = require('./load');
const G = load(['kapp.js']);
const S = G.SIM, K = G.KAPP;
const only = process.argv.slice(2);
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('  FAIL ' + msg); } else if (process.env.V) console.log('  ok   ' + msg); return c; };

// rules
{
  const W = K.build('byrunden');
  const R = new K.GateRun(W, { slot: 0 });
  for (let i = 0; i < 240; i++) R.step(true, true);
  ok(R.time === 0 && Math.abs(R.F.y - R.F.W.pads.home.y - S.FOOT) < 0.05, 'nothing moves before the start');
  R.go();
  // carry the sleigh past gate 2 first: it does not count
  const g1 = W.gates[1];
  R.F.x = g1.x - 1; R.F.y = g1.y; R.F.vx = R.F.vy = 0; R.step(false, false);
  ok(R.next === 0, 'a gate out of order does not count');
  const g0 = W.gates[0];
  R.F.x = g0.x - 4; R.F.y = g0.y; R.F.vx = 8; R.F.vy = 0;
  let passed = false;
  for (let i = 0; i < 240; i++) { R.step(true, true); if (R.events.some((e) => e.type === 'gate')) passed = true; }
  ok(passed && R.next === 1, 'flying through gate 1 counts');
  R.F.crash('test');
  for (let i = 0; i < 240 * 2; i++) R.step(false, false);
  ok(R.crashes === 1 && R.hold && Math.hypot(R.F.x - g0.x, R.F.y - g0.y) < 0.01, 'after a crash it waits at the last gate passed');
  const y = R.F.y;
  for (let i = 0; i < 240; i++) R.step(false, false);
  ok(R.F.y === y, 'it hangs there until the pilot gives gas');
  R.step(true, true);
  ok(!R.hold, 'gas lets it go');
}

for (const c of K.COURSES) {
  if (only.length && only.indexOf(c.id) < 0) continue;
  const W = K.build(c.id);
  // the gates: a wide gap in free air (the sleigh fits through the middle, nothing solid on the line between the
  // tips), inside the level, below the thin air, over the water; not too close to the gate before
  for (const g of W.gates) {
    const name = c.id + ' gate ' + (g.i + 1) + ' (' + g.x + ', ' + g.y + ' ' + g.axis + ')';
    ok(g.gap >= 6, name + ' has a wide gap (' + g.gap.toFixed(1) + ' m)');
    ok(K.circleFree(W, g.x, g.y, 1.8), name + ': the sleigh fits through the middle');
    let line = true;
    for (let t = 0; t <= 1; t += 0.05) if (!K.circleFree(W, G.lerp(g.a[0], g.b[0], t), G.lerp(g.a[1], g.b[1], t), 0.5)) line = false;
    ok(line, name + ': nothing solid between the tips');
    ok(Math.min(g.a[0], g.b[0]) - 3 > W.x0 && Math.max(g.a[0], g.b[0]) + 3 < W.x1, name + ' inside the level');
    ok(Math.max(g.a[1], g.b[1]) < W.top + 2, name + ' under the thin air (top ' + W.top + ')');
    ok(!W.inWater(g.x, Math.min(g.a[1], g.b[1]) - 0.5), name + ' over the water');
    const p = W.gates[g.i - 1];
    if (p) ok(Math.hypot(g.x - p.x, g.y - p.y) >= 20, name + ' is at least 20 m from the gate before');
    ok(g.poles.every((q) => q.len >= 0.5 && q.len <= 14.5), name + ': poles ' + g.poles.map((q) => q.len.toFixed(1)).join(' / '));
  }
  // crossing the line between the tips counts, beside it does not, and either way through counts
  {
    const g = W.gates[0], R = new K.GateRun(W, { slot: 0 });
    R.go();
    // (half a metre on one side, 10 m/s across, for a tenth of a second)
    const fly = (x, y, k) => { R.F.x = x - g.nx * 0.5 * k; R.F.y = y - g.ny * 0.5 * k; R.F.vx = g.nx * 10 * k; R.F.vy = g.ny * 10 * k; for (let i = 0; i < 24; i++) R.step(false, false); };
    fly(g.b[0] + g.ux * 1.5, g.b[1] + g.uy * 1.5, 1);
    ok(R.next === 0, c.id + ': passing beside the tip of gate 1 does not count');
    fly(g.x, g.y, -g.dir);
    ok(R.next === 1, c.id + ': through gate 1 (the other way) counts');
  }
  ok(W.pads.home && !Object.keys(W.cargo).length && !W.stars.length && !Object.keys(W.zones).length, c.id + ': the town without loads, zones or stars');
  // the robot flies it: every skill, all four start places
  for (const [si, sk] of K.SKILL.entries()) {
    const res = [];
    for (let slot = 0; slot < 4; slot++) {
      const R = new K.GateRun(W, { slot }), B = new K.GateBot(R, sk);
      R.go();
      let t = 0;
      const log = [];
      while (!R.done && t < 300) {
        const [l, r] = B.act();
        R.step(l, r);
        t += S.DT;
        for (const e of R.events) if (e.type === 'crash') log.push(t.toFixed(1) + ' crash ' + e.cause + ' at ' + e.x.toFixed(0) + ',' + e.y.toFixed(0) + ' gate ' + (R.next + 1) + ' mode ' + B.mode);
      }
      res.push({ R, B, log });
    }
    const times = res.map((q) => (q.R.done ? q.R.time.toFixed(1) : 'DNF@' + (q.R.next + 1))), cr = res.map((q) => q.R.crashes);
    console.log(`${c.id.padEnd(9)} ${sk.name.padEnd(8)} ${times.join(' / ')}  crashes ${cr.join('/')}`);
    for (const q of res) if (q.log.length) console.log('     ' + q.log.slice(0, 4).join(' | '));
    ok(res.every((q) => q.R.done), c.id + ' ' + sk.name + ': the robot finishes from every start place');
    ok(res.every((q) => q.R.crashes <= (si === 2 ? 2 : 1)), c.id + ' ' + sk.name + ': hardly any crashes');
  }
}
console.log(fails ? `${fails} FAILED` : 'ALL OK');
process.exitCode = fails ? 1 : 0;
