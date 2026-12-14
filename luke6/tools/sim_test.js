'use strict';
// Flies every level with the robot pilot (same two on/off engines as a player) and checks that it can be finished:
// all deliveries made, the finish pad reached, no crash, fuel to spare. Also a few physics checks.
// usage: node luke6/tools/sim_test.js [assist=normal] [level ids...]
const load = require('./load');
const G = load();
const S = G.SIM;
if (process.env.FUEL) G.FUEL_OVERRIDE = +process.env.FUEL;
const args = process.argv.slice(2);
const assist = args[0] && S.ASSIST[args[0]] ? args.shift() : 'normal';
const only = args;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('  FAIL ' + msg); } return c; };

// physics: resting on the home pad stays put; both engines climb; one engine tips the sleigh the right way
{
  const W = G.LEVELS.build('provetur');
  const M = new S.Mission(W);
  for (let i = 0; i < 240 * 3; i++) M.step(false, false);
  ok(Math.abs(M.F.y - W.start.y) < 0.05 && Math.abs(M.F.vx) < 0.01 && M.F.landed === 'home', 'rests on the pad (y ' + M.F.y.toFixed(3) + ' vs ' + W.start.y.toFixed(3) + ')');
  for (let i = 0; i < 240; i++) M.step(true, true);
  ok(M.F.y > W.start.y + 1.2 && M.F.vy > 2, 'both engines climb (vy ' + M.F.vy.toFixed(2) + ')');
  for (let i = 0; i < 120; i++) M.step(true, false);
  ok(M.F.a < -0.2 && M.F.vx > 0.2, 'left engine tips right and drifts right (a ' + M.F.a.toFixed(2) + ', vx ' + M.F.vx.toFixed(2) + ')');
  for (let i = 0; i < 240; i++) M.step(true, true);
  ok(Math.abs(M.F.a) < 0.12, 'both engines bring it upright (a ' + M.F.a.toFixed(3) + ')');
}
// every level
for (const def of G.LEVELS.list) {
  if (only.length && only.indexOf(def.id) < 0) continue;
  const W = G.LEVELS.build(def.id);
  const M = new S.Mission(W, { assist });
  const bot = new S.Bot(M);
  const log = [];
  let maxT = 900, t = 0, lastMode = '', stuck = 0, lx = 0, ly = 0;
  while (!M.done && t < maxT) {
    const [L, R] = bot.act();
    M.step(L, R);
    t += S.DT;
    for (const e of M.events) if (['hook', 'deliver', 'crash', 'lost', 'visit', 'done', 'respawn', 'star'].indexOf(e.type) >= 0) log.push(t.toFixed(1) + ' ' + e.type + (e.id ? ' ' + e.id : '') + (e.pad ? ' ' + e.pad : '') + (e.cause ? ' ' + e.cause : '') + (e.why ? ' ' + e.why : ''));
    if (Math.round(t * 240) % 2400 === 0) { if (Math.hypot(M.F.x - lx, M.F.y - ly) < 0.5) stuck++; else stuck = 0; lx = M.F.x; ly = M.F.y; if (stuck > 6) break; }
  }
  const F = M.F;
  console.log(`${def.id.padEnd(11)} ${M.done ? 'DONE' : 'NOT DONE'} time ${M.total.toFixed(1)} s (par ${def.par.join('/')}) crashes ${M.crashes} fuel ${(M.fuelUsed).toFixed(0)}/${W.fuel} maxDmg ${M.maxDmg.toFixed(0)} delivered ${M.nDone}/${M.nDeliver}`);
  if (!M.done || M.crashes) { console.log('   ' + log.join(' | ')); console.log(`   at ${F.x.toFixed(1)},${F.y.toFixed(1)} v ${F.vx.toFixed(1)},${F.vy.toFixed(1)} a ${F.a.toFixed(2)} mode ${bot.mode} target ${bot.target.map((v) => v.toFixed(1))} hook ${F.hook ? F.hook.id : '-'} landed ${F.landed}`); }
  ok(M.done, def.id + ' finished');
  ok(M.crashes === 0, def.id + ' no crash');
}
console.log(fails ? `${fails} FAILED` : 'ALL OK');
process.exitCode = fails ? 1 : 0;
