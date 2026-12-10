'use strict';
// Shot windows: for each flipper, sweep the flip timing in 2.5 ms steps and report how many ms of timing
// send the ball to each target first. Two techniques: from a cradle (drop the flipper, flip after d) and
// live (ball rolls down the inlane, flip at t). usage: node tools/windows.js [json-overrides-for-PHYS]
const G = require('./load.js')();
const T = G.TABLE, DT = 1 / 480;
if (process.argv[2]) Object.assign(G.PHYS, JSON.parse(process.argv[2]));
const NAMES = { rampTop: 'RAMP', saucer: 'SAUCER', drop: 'DROPS', orbitTop: 'ORBIT', 'su:K': 'K', 'su:L': 'LYS', 'su:Y': 'LYS', 'su:S': 'LYS', top: 'LANES', bumper: 'BUMPERS' };
function run(side, d, live) {
  const w = new G.World(T);
  const fl = w.flippers[side];
  const b = w.addBall(side === 0 ? 32 : 208, live ? 440 : 470, 0, live ? 120 : 60);
  const ev = [];
  w.onEvent = (t, a) => {
    if (t === 'drain') { ev.push('drain'); w.removeBall(a); return; }
    if (t === 'trigger') ev.push(a); else if (t === 'rollover') { if (a.group === 'top') ev.push('top'); }
    else if (t === 'standup') ev.push('su:' + a.id); else if (t !== 'hit' && t !== 'spin' && t !== 'spinStart') ev.push(t);
    if (t === 'saucer') w.ejectSaucer();
  };
  let t = 0, v = 0;
  const t0 = live ? 0 : 2.6;
  fl.pressed = !live;
  while (t < t0 + d + 2.5 && w.balls.length) {
    if (t >= t0 && t < t0 + d) fl.pressed = false; else if (t >= t0 + d && t < t0 + d + 0.25) fl.pressed = true; else if (t >= t0 + d + 0.25) fl.pressed = false;
    w.step(DT); t += DT;
    if (!v && t > t0 + d + 0.02 && b.y < 545 && b.vy < 0) v = Math.hypot(b.vx, b.vy);
  }
  for (const e of ev) if (NAMES[e]) return { first: NAMES[e], v };
  return { first: 'none', v };
}
const out = {};
for (const live of [false, true]) for (const side of [0, 1]) {
  const counts = {}; let weak = 0, n = 0;
  const lo = live ? 0.2 : 0.02, hi = live ? 1.3 : 1.1;
  for (let d = lo; d <= hi; d += 0.0025) { const r = run(side, d, live); counts[r.first] = (counts[r.first] || 0) + 1; if (r.v && r.v < 500) weak++; if (r.v) n++; }
  const key = (live ? 'live ' : 'cradle ') + (side ? 'R' : 'L');
  out[key] = counts;
  console.log(key.padEnd(9), Object.entries(counts).filter(([k]) => k !== 'none').sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${Math.round(c * 2.5)}ms`).join(', '), `| weak(<500px/s) ${Math.round((weak / Math.max(1, n)) * 100)}% of flips that hit the ball`);
}
