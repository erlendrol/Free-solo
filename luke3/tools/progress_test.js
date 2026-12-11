'use strict';
// Missions, levels, unlocks, totals, high scores and save robustness.
// usage: node luke3/tools/progress_test.js
const G = require('./load.js')();
const fails = [];
const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails.push(msg); };
const mkStore = (init) => { const d = Object.assign({}, init); return { get: (k, def) => (k in d ? JSON.parse(JSON.stringify(d[k])) : def), set: (k, v) => { d[k] = JSON.parse(JSON.stringify(v)); }, d }; };
const stats = (o) => Object.assign({ dist: 0, score: 0, flips: 0, maxFlips: 0, grind: 0, maxGrind: 0, delivered: 0, stars: 0, presents: 0, bounces: 0, perfects: 0, maxCombo: 0, maxAir: 0, rocks: 0, avalanches: 0, flipDeliver: 0, zone: 0 }, o);

// every level has three distinct, valid missions with readable text, far beyond the authored ones
for (let lvl = 1; lvl <= 60; lvl++) {
  const ms = G.levelMissions(lvl);
  const ok = ms.length === 3 && new Set(ms.map((m) => m.type)).size === 3 && ms.every((m) => G.MISSION_TYPES[m.type] && m.n > 0 && typeof G.missionText(m) === 'string' && !/undefined|NaN/.test(G.missionText(m)));
  if (!ok) check(false, `level ${lvl} missions ${JSON.stringify(ms)}`);
}
check(true, 'levels 1..60 have three distinct valid missions');
check(G.levelMissions(20).map((m) => m.type + m.n).join() === G.levelMissions(20).map((m) => m.type + m.n).join(), 'procedural levels are stable');
console.log('  e.g. level 1:', G.levelMissions(1).map(G.missionText).join(' | '));
console.log('  e.g. level 5:', G.levelMissions(5).map(G.missionText).join(' | '));

// a run completes missions as it goes, the rest at the end; all three -> level up + unlock
{
  const st = mkStore();
  const P = new G.Progress(st);
  check(P.level === 1 && P.rank() === 'FJØSNISSE', 'fresh progress: level 1');
  P.startRun();
  check(P.check(stats({ dist: 100 })).length === 0, 'nothing done at 100 m');
  check(JSON.stringify(P.check(stats({ dist: 260, flips: 1 }))) === '[0,1]', 'distance + backflip complete mid-run');
  check(P.check(stats({ dist: 300, flips: 2 })).length === 0, 'already done missions are not reported twice');
  let r = P.finishRun(stats({ dist: 300, flips: 2, stars: 10, score: 5000 }));
  check(r.levelUp === null && P.level === 1 && r.best.dist && r.place === 0, 'two of three: no level up yet, best distance recorded');
  P.startRun();
  P.check(stats({ stars: 30 }));
  r = P.finishRun(stats({ stars: 30, dist: 50, score: 900 }));
  check(r.levelUp && r.levelUp.to === 2 && P.level === 2 && r.levelUp.unlocks.some((u) => u.id === 'marius'), 'third mission -> level 2 + hat unlocked');
  check(P.d.done.every((d) => !d) && P.d.unlocked.hat.indexOf('marius') >= 0, 'new level starts with three open missions');
  check(P.equip('hat', 'marius') && P.d.equip.hat === 'marius', 'equip unlocked hat');
  check(!P.equip('hat', 'krone') && P.d.equip.hat === 'marius', 'locked hat cannot be equipped');
  check(P.d.scores.length === 2 && P.d.scores[0].score === 5000, 'high score list sorted');
  // saved and loaded
  const P2 = new G.Progress(st);
  check(P2.level === 2 && P2.d.equip.hat === 'marius' && P2.d.totals.runs === 2 && P2.d.totals.dist === 350, 'progress persists');
}
// "in total" missions count from when they appear
{
  const st = mkStore();
  const P = new G.Progress(st);
  P.d.level = 4; P.d.done = [false, false, false]; P.d.totals.stars = 500; P.d.base = [0, 0, 500];
  P.startRun();
  const s0 = P.status(stats({ stars: 40 }))[2];
  check(s0.type === 'tstars' && s0.value === 40 && !s0.done, 'total stars counts from the level start');
  P.finishRun(stats({ stars: 70 }));
  check(P.status(null)[2].value === 70, 'total carries over between runs');
  P.startRun();
  check(JSON.stringify(P.check(stats({ stars: 30 }))) === '[2]', 'total stars completes across runs');
}
// level ups all the way: unlock everything, no crashes
{
  const st = mkStore();
  const P = new G.Progress(st);
  for (let i = 0; i < 30; i++) { P.d.done = [true, true, true]; P.startRun(); P.finishRun(stats({ dist: 10, score: 10 })); }
  const all = Object.keys(G.COSMETICS).every((c) => G.COSMETICS[c].every((it) => P.d.unlocked[c].indexOf(it.id) >= 0));
  check(P.level === 31 && all && /JULENISSE/.test(P.rank()), `30 level ups -> level ${P.level}, everything unlocked, rank ${P.rank()}`);
  check(P.nextUnlock() === null, 'nothing left to unlock');
}
// broken or foreign saves never break the game
{
  for (const bad of [null, 'x', 42, { v: 2, level: 9 }, { v: 1, level: 'abc', done: 'no', totals: null, scores: [null, { score: 'x' }], equip: { hat: 'krone' } }, { v: 1, level: -5 }, { v: 1, level: 1e9 }]) {
    const P = new G.Progress(mkStore({ progress: bad }));
    const okLvl = P.level >= 1 && P.level <= 999;
    const okEq = P.d.unlocked.hat.indexOf(P.d.equip.hat) >= 0;
    if (!okLvl || !okEq || P.status(null).length !== 3) check(false, `bad save ${JSON.stringify(bad)} -> level ${P.level}`);
  }
  check(true, 'broken saves load as sane progress');
}
console.log(fails.length ? 'FAILURES:\n' + fails.join('\n') : 'ALL OK');
process.exitCode = fails.length ? 1 : 0;
