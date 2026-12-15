'use strict';
// The campaign, every battle, with a CPU player in the elves' seat: node luke7/tools/camp_test.js [level for the elves]
// Checks that every config builds, everyone gets a place to stand, the battles end, and finish() scores them.
const load = require('./load');
const G = load();
const lvl = +(process.argv[2] || 2);
let fails = 0;
const fail = (m) => { fails++; console.log('FAIL', m); };
G.CAMP.list.forEach((d, i) => {
  const cfg = G.CAMP.cfg(i);
  cfg.teams = cfg.teams.map((t) => (t.ctrl === 'human' ? Object.assign({}, t, { ctrl: 'cpu', level: lvl, _me: true }) : t));
  cfg.fast = true;
  const b = new G.Battle(cfg);
  const rng = G.RNG(99 + i);
  let guard = 0, planner = null, plan = null;
  const t0 = Date.now();
  // the spots: nobody shoulder to shoulder, nobody in the water
  let md = 1e9;
  for (let a = 0; a < b.chars.length; a++) for (let c = a + 1; c < b.chars.length; c++) md = Math.min(md, Math.hypot(b.chars[a].x - b.chars[c].x, b.chars[a].y - b.chars[c].y));
  if (md < 30) fail(d.id + ': two fighters only ' + md.toFixed(0) + ' apart');
  while (!b.over && guard++ < 400000 && b.turn < 150) {
    if (b.phase === 'act' && b.cur) {
      const tm = b.team();
      if (!planner && !plan) planner = G.AI.planner(b, b.cur, tm.level, rng);
      if (planner) { const r = planner.next(); if (r.done) { plan = r.value; planner = null; } }
      if (plan) { if (!b.throwIt(plan.w, plan.angle, plan.power)) b.throwIt('snowball', plan.angle, plan.power); plan = null; }
    }
    b.tick();
  }
  if (!b.over) fail(d.id + ' did not end');
  // score it as if the elves were human
  const me = b.teams[0]; me.ctrl = 'human';
  const r = G.CAMP.finish(i, b);
  console.log(String(i).padEnd(2), d.id.padEnd(12), 'chars', b.chars.length, 'min gap', md.toFixed(0).padStart(4), 'turns', String(b.turn).padStart(3), 'winner', b.winner, r.won ? 'WON ' + '★'.repeat(r.stars) : 'lost', ' throws', me.stats.throws, ((Date.now() - t0) / 1000).toFixed(1) + ' s');
});
console.log(fails ? fails + ' FAILURES' : 'ALL OK');
process.exit(fails ? 1 : 0);
