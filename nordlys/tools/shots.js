'use strict';
// Flipper shot map: from a cradled ball, drop the flipper for `d` seconds and flip again.
// Prints where the ball goes first for each delay (both flippers). usage: node tools/shots.js [verbose]
const G = require('./load.js')();
const T = G.TABLE;
const DT = 1 / 480;
function classify(ev) {
  const keys = ['rampTop', 'rampFail', 'saucer', 'drop', 'standup', 'orbitIn', 'orbitTop', 'bumper', 'rollover', 'sling', 'cabin', 'drain'];
  for (const e of ev) {
    for (const k of keys) if (e.startsWith(k)) return e;
  }
  return 'none';
}
function shot(side, d, opts = {}) {
  const w = new G.World(T);
  const fl = w.flippers[side === 'L' ? 0 : 1];
  const start = side === 'L' ? [32, 710] : [208, 710];
  const b = w.addBall(start[0], start[1], 0, 60);
  const ev = [];
  let maxUp = 0, exitV = 0, exitDir = 0, released = false;
  w.onEvent = (t, a, bb, c) => {
    if (t === 'drain') { w.removeBall(a); ev.push('drain'); return; }
    if (t === 'hit') { if (a === 'cabin' || a === 'lysBlock' || a === 'rampBase' || a === 'orbitWall' || a === 'kBlock') ev.push('wall:' + a); return; }
    if (t === 'trigger') ev.push(a); else if (t === 'rollover') ev.push('rollover:' + a.id);
    else ev.push(t + (a && a.id ? ':' + a.id : ''));
  };
  let t = 0;
  fl.pressed = true;               // cradle
  const tC = opts.live ? 0 : 2.2;
  const tFlip = opts.live ? opts.live + d : tC + d;
  if (opts.live) fl.pressed = false;
  let state = 'cradle';
  while (t < 5 && w.balls.length) {
    if (state === 'cradle' && t >= tC) { fl.pressed = false; state = 'drop'; }
    if (state === 'drop' && t >= tFlip) { fl.pressed = true; state = 'flip'; }
    if (state === 'flip' && t > tFlip + 0.25) { fl.pressed = false; state = 'done'; }
    w.step(DT); t += DT;
    if (state === 'flip' || state === 'done') {
      if (!released && b.y < 800 && t > tFlip) { released = true; exitV = Math.hypot(b.vx, b.vy); exitDir = Math.atan2(b.vx, -b.vy) * 180 / Math.PI; }
    }
    
  }
  const first = classify(ev.filter((e) => !e.startsWith('rollover:in') && !e.startsWith('rollover:out')));
  return { d, first, exitV: Math.round(exitV), exitDir: Math.round(exitDir), ev };
}
const verbose = process.argv[2] === 'v';
for (const side of ['L', 'R']) {
  const rows = [];
  for (let d = 0.0; d <= 0.4001; d += 0.02) rows.push(shot(side, d));
  console.log(`--- ${side} flipper (cradle -> drop d s -> flip)`);
  for (const r of rows) console.log(`d=${r.d.toFixed(2)} v=${r.exitV} dir=${r.exitDir} -> ${r.first}` + (verbose ? '   ' + r.ev.slice(0, 8).join(' ') : ''));
}
// live shots: ball rolls down the inlane, flip `d` s after t0 (no cradle)
for (const side of ['L', 'R']) {
  console.log(`--- ${side} flipper live (inlane roll-down, flip at t)`);
  for (let d = 0.40; d <= 0.80; d += 0.02) {
    const r = shot(side, d, { live: 0.0001 });
    console.log(`t=${d.toFixed(2)} v=${r.exitV} dir=${r.exitDir} -> ${r.first}` + (verbose ? '   ' + r.ev.slice(0, 8).join(' ') : ''));
  }
}
