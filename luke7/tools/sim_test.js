'use strict';
// Whole battles, CPU against CPU, on every map: node luke7/tools/sim_test.js [battles per map] [level]
// Checks that battles end, nothing turns NaN, fighters stay in the world, the save/restore round trip works,
// and prints how the CPU players do (hits, damage, turns).
const load = require('./load');
const G = load();
const n = +(process.argv[2] || 2), lvl = process.argv[3] != null ? +process.argv[3] : null;
let fails = 0;
const fail = (m) => { fails++; console.log('FAIL', m); };
function play(b, maxTurns, rng) {
  let guard = 0, planner = null, plan = null, hold = 0;
  const t0 = Date.now();
  while (!b.over && guard++ < 200000) {
    if (b.phase === 'act' && b.cur) {
      const tm = b.team();
      if (!planner && !plan) planner = G.AI.planner(b, b.cur, tm.level, rng);
      if (planner) { const r = planner.next(); if (r.done) { plan = r.value; planner = null; } }
      if (plan) { if (!b.throwIt(plan.w, plan.angle, plan.power)) b.throwIt('snowball', plan.angle, plan.power); plan = null; }
    }
    b.tick();
    for (const c of b.chars) if (!isFinite(c.x) || !isFinite(c.y) || !isFinite(c.hp)) { fail('NaN fighter ' + JSON.stringify(c)); return null; }
    if (b.turn > maxTurns) break;
  }
  return { ms: Date.now() - t0, ticks: guard };
}
const sum = { battles: 0, turns: 0, over: 0, throws: 0, hits: 0, dmg: 0, ms: 0, kos: 0 };
for (const th of G.Maps.THEMES) {
  for (let k = 0; k < n; k++) {
    const seed = 1000 + k * 77 + th.length;
    const nt = 2 + (k % 3);
    const teams = [];
    for (let i = 0; i < nt; i++) teams.push({ faction: G.FACTION_IDS[i], color: i, ctrl: 'cpu', level: lvl != null ? lvl : (k + i) % 3 });
    const b = new G.Battle({ theme: th, seed, teams, per: 3, turnTime: 45, fast: true, sudden: 8 });
    // save/restore at the first turn
    if (k === 0) {
      const s = JSON.stringify(b.save());
      const b2 = G.Battle.restore(JSON.parse(s));
      if (b2.chars.length !== b.chars.length || b2.cur.id !== b.cur.id || b2.wind !== b.wind) fail('restore mismatch');
      const d = b2.chars.map((c, i) => Math.hypot(c.x - b.chars[i].x, c.y - b.chars[i].y)).reduce((a, z) => Math.max(a, z), 0);
      if (d > 3) fail('restore moved a fighter by ' + d);
      console.log('  save size', (s.length / 1024).toFixed(0), 'KB');
    }
    const r = play(b, 120, G.RNG(seed));
    if (!r) continue;
    sum.battles++; sum.turns += b.turn; sum.ms += r.ms;
    if (b.over) sum.over++; else fail(th + ' seed ' + seed + ' did not end in 120 turns');
    for (const tm of b.teams) { sum.throws += tm.stats.throws; sum.hits += tm.stats.hits; sum.dmg += tm.stats.dmg; sum.kos += tm.stats.kos; }
    const stray = b.chars.filter((c) => !c.dead && (c.x < 0 || c.x > b.T.w || c.y > b.T.water));
    if (stray.length) fail('fighter outside but alive');
    console.log(th.padEnd(11), 'seed', seed, nt + ' teams', 'turns', String(b.turn).padStart(3), 'rounds', b.round, 'winner', b.winner, b.winner >= 0 ? G.FACTION_IDS[b.winner] : '-', ' ', (r.ms / 1000).toFixed(1) + ' s', ' levels', teams.map((t) => t.level).join(''),
      ' hits', b.teams.map((t) => t.stats.hits + '/' + t.stats.throws).join(' '));
  }
}
console.log(`\n${sum.battles} battles, ${sum.over} ended, avg ${(sum.turns / sum.battles).toFixed(1)} turns, hit rate ${(100 * sum.hits / Math.max(1, sum.throws)).toFixed(0)}%, ${(sum.ms / sum.battles / 1000).toFixed(1)} s CPU each`);
console.log(fails ? fails + ' FAILURES' : 'ALL OK');
process.exit(fails ? 1 : 0);
