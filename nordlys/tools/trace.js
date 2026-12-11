'use strict';
// Dump table geometry + ball traces as JSON for tools/plot.py
// usage: node tools/trace.js <scenario> [args] > /tmp/trace.json
const G = require('./load.js')();
const T = G.TABLE;
function geometry(w) {
  return {
    segs: w.segs.map((s) => [s.ax, s.ay, s.bx, s.by, s.type, s.rad]),
    circles: w.circles.map((c) => [c.x, c.y, c.r, c.type]),
    flippers: w.flippers.map((f) => [f.x, f.y, f.len, f.r1, f.r2, f.side]),
    ramp: [T.ramp.incline, T.ramp.wire, T.bridge.incline, T.bridge.path, T.vuk.path],
    captive: [T.captive.m, T.captive.u, T.captive.L, T.captive.r],
    toy: [T.sleighToy.x0, T.sleighToy.x1, T.sleighToy.y, T.sleighToy.len, T.sleighToy.rad],
    lock: [T.lock.x, T.lock.y, T.lock.capR], H: T.H, W: T.W,
    triggers: T.triggers.map((t) => [t.a, t.b]),
    rollovers: T.rollovers.map((r) => [r.x, r.y, r.r]),
    saucer: [T.saucer.x, T.saucer.y, T.saucer.capR],
  };
}
function run(setup, secs, ctl) {
  const w = new G.World(T);
  const tr = [];
  const ev = [];
  w.onEvent = (t, a) => { if (t === 'drain') w.removeBall(a); if (t !== 'hit' && t !== 'spin') ev.push(t + ':' + (a && a.id || a)); };
  const b = setup(w);
  let t = 0;
  while (t < secs && w.balls.length) {
    if (ctl) ctl(w, t, b);
    w.step(); t += 1 / 480;
    if (w.stats.steps % 8 === 0) for (const bb of w.balls) if (bb === b) tr.push([+b.x.toFixed(1), +b.y.toFixed(1), b.mode === 'rail' ? 1 : 0]);
  }
  return { tr, ev, geo: geometry(w), flipA: w.flippers.map((f) => f.a) };
}
module.exports = { run, geometry };
if (require.main === module) {
  const sc = process.argv[2] || 'plunge';
  const arg = parseFloat(process.argv[3] || '0.8');
  let out;
  if (sc === 'plunge') {
    out = run((w) => { const b = w.serveBall(); w.plungerPull = arg; return b; }, 8, (w, t) => { if (Math.abs(t - 0.5) < 1 / 960) w.releasePlunger(); });
  } else if (sc === 'drop') {
    const x = arg, y = parseFloat(process.argv[4] || '300');
    out = run((w) => w.addBall(x, y, parseFloat(process.argv[5] || '0'), parseFloat(process.argv[6] || '0')), 8);
  }
  process.stdout.write(JSON.stringify(out));
}
