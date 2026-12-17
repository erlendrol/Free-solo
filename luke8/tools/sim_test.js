'use strict';
// Plays every night with the test player and prints how it went. Checks: a good player wins every night on NORMAL,
// a player who does nothing loses, and the same seed gives the same night (determinism).
//   node luke8/tools/sim_test.js [map|all] [level 0..2] [skill 0..1] [seed]
const G = require('./load')();
const [which = 'all', lvA = '1', skA = '1', seedA = '7'] = process.argv.slice(2);
function play(map, level, skill, seed, opts) {
  opts = opts || {};
  const sim = new G.Sim({ map, level, seed, n: opts.n || 1, endless: !!opts.endless });
  const bots = [];
  for (let p = 0; p < sim.n; p++) bots.push(new G.Bot(sim, p, skill));
  const leaks = {};
  let ticks = 0;
  const cap = opts.endless ? 60 * 60 * 30 : 60 * 60 * 12;
  while (!sim.s.over && ticks < cap) {
    if (skill > 0) for (const b of bots) b.tick(G.DT);
    else if (!sim.s.started) sim.cmd({ k: 'call' }, 0);
    sim.step();
    for (const e of sim.ev) if (e.e === 'steal') leaks[e.k] = (leaks[e.k] || 0) + e.n;
    sim.ev.length = 0;
    ticks++;
  }
  const s = sim.s;
  const tw = {}; for (const t of s.towers) tw[t.type] = (tw[t.type] || '') + (t.lv + 1);
  return { map, over: s.over || 'timeout', cookies: s.cookies + '/' + s.cookiesMax, stars: sim.stars(), t: s.t.toFixed(0), kills: s.kills, waves: s.waveSpawned, gold: s.gold.map((g) => g | 0).join('/'), towers: Object.entries(tw).map(([k, v]) => k + ':' + v).join(' '), leaks: JSON.stringify(leaks), hash: sim.hash() };
}
const maps = which === 'all' ? G.MAPS.map((m) => m.id) : which.split(',');
let bad = 0;
for (const m of maps) {
  const r = play(m, +lvA, +skA, +seedA);
  console.log(`${r.map.padEnd(10)} ${r.over.padEnd(5)} cookies ${r.cookies.padEnd(6)} ★${r.stars} t ${r.t}s kills ${r.kills} gold ${r.gold}  ${r.towers}  leaks ${r.leaks}`);
  if (+skA >= 1 && +lvA <= 1 && r.over !== 'win') bad++;
}
if (which === 'all' && +skA >= 1) {
  const a = play('garden', 1, 1, 3), b = play('garden', 1, 1, 3);
  console.log('determinism', a.hash === b.hash ? 'OK' : 'DIFFERENT ' + a.hash + ' ' + b.hash);
  if (a.hash !== b.hash) bad++;
  const idle = play('bakklandet', 1, 0, 3);
  console.log('idle player on bakklandet:', idle.over, idle.cookies);
  if (idle.over !== 'lose') bad++;
}
console.log(bad ? 'FAIL ' + bad : 'ALL OK');
