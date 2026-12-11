'use strict';
// Shot windows: for each flipper, sweep the flip timing in 2.5 ms steps (table time) and report how many ms of
// real timing send the ball to each target first (the table runs at PHYS.timeScale, so real ms = table ms / scale). Techniques: from a cradle (hold the flipper up, drop it, flip after d)
// and live (the ball comes down the feeding lane, flip at t).
// usage: node tools/windows.js [flippers=L,R,UL,UR] [json-overrides-for-PHYS] [v]
const G = require('./load.js')();
const T = G.TABLE, DT = 1 / 480;
const which = (process.argv[2] || 'L,R,UL,UR').split(',');
if (process.argv[3] && process.argv[3] !== '-') Object.assign(G.PHYS, JSON.parse(process.argv[3]));
const verbose = process.argv[4] === 'v';
const NAMES = {
  rampTop: 'SKIJUMP', bridgeTop: 'BRIDGE', tramTop: 'TRAM', 'su:R': 'REN', 'su:E': 'REN', 'su:N': 'REN', saucer: 'CHIMNEY', lock: 'LOCK', captiveHit: 'SNOWBALL', toyHit: 'SLEIGH',
  drop: 'PRESENTS', orbitTop: 'LOOP', 'su:K': 'K', 'su:L': 'BELLS', 'su:Y': 'BELLS', 'su:S': 'BELLS', top: 'LANES', bumper: 'BUMPERS',
};
// where a ball starts for each flipper: [x, y, vx, vy] cradle / live
const START = {
  L: { cradle: [32, 710, 0, 60], live: [32, 680, 0, 120] },
  R: { cradle: [208, 710, 0, 60], live: [208, 680, 0, 120] },
  UL: { cradle: [47, 300, 0, 40], live: [47, 200, 0, 60] },
  UR: { cradle: [218, 200, 0, 40], live: [218, 190, 0, 60] },
};
function run(fi, d, live) {
  const w = new G.World(T);
  w.toy.on = false; // keep the sleigh parked in the middle of its track for repeatable numbers
  const fl = w.flippers[fi];
  const st = START[fl.id][live ? 'live' : 'cradle'];
  const b = w.addBall(st[0], st[1], st[2], st[3]);
  const ev = [];
  w.onEvent = (t, a) => {
    if (t === 'drain') { ev.push('drain'); w.removeBall(a); return; }
    if (t === 'trigger') ev.push(a); else if (t === 'rollover') { if (a.group === 'top') ev.push('top'); }
    else if (t === 'standup') ev.push('su:' + a.id); else if (t !== 'hit' && t !== 'spin' && t !== 'spinStart') ev.push(t);
    if (t === 'saucer') w.ejectSaucer();
    if (t === 'lock') w.ejectLock();
  };
  let t = 0, v = 0;
  const t0 = live ? 0 : 2.6;
  fl.pressed = !live;
  let flipT = -1;
  while (t < t0 + d + 2.5 && w.balls.length) {
    if (t >= t0 && t < t0 + d) fl.pressed = false; else if (t >= t0 + d && t < t0 + d + 0.25) { if (!fl.pressed) flipT = t; fl.pressed = true; } else if (t >= t0 + d + 0.25) fl.pressed = false;
    w.step(DT); t += DT;
    if (!v && flipT > 0 && t > flipT + 0.02 && Math.hypot(b.x - fl.x, b.y - fl.y) > fl.len + 8 && b.vy < 0) v = Math.hypot(b.vx, b.vy);
  }
  for (const e of ev) if (NAMES[e]) return { first: NAMES[e], v, ev };
  return { first: 'none', v, ev };
}
const out = {};
for (const live of [false, true]) for (const id of which) {
  const fi = T.flippers.findIndex((f) => f.id === id);
  const counts = {}; let weak = 0, n = 0;
  const upper = T.flippers[fi].upper;
  const lo = live ? (upper ? 0.05 : 0.2) : 0.02, hi = live ? (upper ? 1.4 : 1.3) : 1.1;
  const rows = [];
  for (let d = lo; d <= hi; d += 0.0025) {
    const r = run(fi, d, live);
    counts[r.first] = (counts[r.first] || 0) + 1;
    if (r.v && r.v < 500) weak++; if (r.v) n++;
    if (verbose && Math.round(d / 0.0025) % 8 === 0) rows.push(`  d=${d.toFixed(3)} v=${Math.round(r.v)} ${r.first}  ${r.ev.slice(0, 6).join(' ')}`);
  }
  const key = (live ? 'live ' : 'cradle ') + id;
  out[key] = counts;
  const ms = (c) => Math.round((c * 2.5) / G.PHYS.timeScale);
  console.log(key.padEnd(10), Object.entries(counts).filter(([k]) => k !== 'none').sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${ms(c)}ms`).join(', '), `| weak(<500px/s) ${Math.round((weak / Math.max(1, n)) * 100)}%`);
  if (verbose) console.log(rows.join('\n'));
}
module.exports = out;
