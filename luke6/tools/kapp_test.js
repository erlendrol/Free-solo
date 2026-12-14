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
  // the gates: in free air (no solid inside the ring, a little margin), inside the level, under the thin air
  const hit = { d: 0, nx: 0, ny: 0, P: null };
  for (const g of W.gates) {
    let solid = null;
    for (const P of W.polys) if (S.circleHit(P, g.x, g.y, g.r + 0.3, hit)) { solid = P.tag + ' ' + P.x0.toFixed(0) + '..' + P.x1.toFixed(0); break; }
    ok(!solid, c.id + ' gate ' + (g.i + 1) + ' (' + g.x + ', ' + g.y + ') is in free air' + (solid ? ' (touches ' + solid + ')' : ''));
    ok(g.x - g.r > W.x0 && g.x + g.r < W.x1, c.id + ' gate ' + (g.i + 1) + ' inside the level');
    ok(g.y + g.r < W.top + 2, c.id + ' gate ' + (g.i + 1) + ' under the thin air (top ' + W.top + ')');
    ok(!W.inWater(g.x, g.y - g.r), c.id + ' gate ' + (g.i + 1) + ' over the water');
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
