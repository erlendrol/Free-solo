'use strict';
// Headless physics test suite. usage: node tools/phystest.js [randomBalls=3000]
// 1. random balls (random place/velocity, random flipper patterns): no escape, no NaN, no wall crossing
// 2. max-speed shots aimed at walls, posts, slings and flippers: no tunnelling
// 3. stuck-ball rescue works (artificial shelf)
// 4. shot map from a cradled flipper: how often each target is reached
const G = require('./load.js')({ rules: true });
const T = G.TABLE;
const DT = 1 / 480;
const N = parseInt(process.argv[2] || '3000', 10);
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('FAIL:', msg); } };
let rng = 12345;
const rand = () => { rng = (rng * 1103515245 + 12345) & 0x7fffffff; return rng / 0x7fffffff; };

const proto = new G.World(T);
const solid = proto.segs.filter((s) => s.type === 'wall' || s.type === 'sling' || s.type === 'standup');

function insideAllowed(x, y, r) {
  const tol = 0.75;
  if (x < 8 + r - tol || x > 248 - r + tol) return false;
  if (y < 20 + r - tol) return false;
  if (y < 64 && x < 52 && Math.hypot(x - 52, y - 64) > 44 - r + tol) return false;
  if (y < 68 && x > 200 && Math.hypot(x - 200, y - 68) > 48 - r + tol) return false;
  return true;
}
function freeSpot(r) {
  for (let k = 0; k < 1000; k++) {
    const x = 12 + rand() * 232, y = 20 + rand() * (T.H - 50);
    if (!insideAllowed(x, y, r + 1)) continue;
    let ok = true;
    for (const s of proto.segs) {
      let t = ((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.len2; t = Math.max(0, Math.min(1, t));
      if (Math.hypot(x - (s.ax + s.dx * t), y - (s.ay + s.dy * t)) < r + s.rad + 1) { ok = false; break; }
    }
    for (const c of proto.circles) if (Math.hypot(x - c.x, y - c.y) < r + c.r + 1) ok = false;
    for (const f of proto.flippers) if (Math.hypot(x - f.x, y - f.y) < f.len + 10) ok = false;
    if (Math.hypot(x - proto.cap.x, y - proto.cap.y) < r * 2 + 2) ok = false;
    if (Math.abs(y - T.sleighToy.y) < 16 && x > T.sleighToy.x0 - 20 && x < T.sleighToy.x1 + 20) ok = false;
    if (x > 230 && y > 170) ok = false; // not inside the shooter lane walls region
    // inside solid blocks?
    if (inBlock(x, y) || pip(CAPV, x, y)) ok = false;
    if (ok) return [x, y];
  }
  return [120, 400];
}
function pip(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const BLOCKS = [
  T.walls.find((w) => w.id === 'cabin').pts,
  T.walls.find((w) => w.id === 'lysBlock').pts,
  T.walls.find((w) => w.id === 'stable').pts,
];
// the snowball channel behind the captive ball's rest spot is off limits for a play ball's centre
const CAPV = (() => { const K = T.captive; const nx = -K.u[1], ny = K.u[0]; const h = K.half - 1.5; const p = (s, o) => [K.m[0] + K.u[0] * s + nx * o, K.m[1] + K.u[1] * s + ny * o]; return [p(4, -h), p(K.L + 6, -h), p(K.L + 6, h), p(4, h)]; })();
const rampBase = T.walls.find((w) => w.id === 'rampBase').pts;
function inBlock(x, y) {
  for (const b of BLOCKS) if (pip(b, x, y)) return true;
  if (pip(rampBase, x, y)) return true;
  return false;
}
// a play ball may follow the snowball into its channel, but never get past it
function pastCaptive(w, b) {
  const K = T.captive, dx = b.x - K.m[0], dy = b.y - K.m[1];
  const sAlong = dx * K.u[0] + dy * K.u[1], lat = -dx * K.u[1] + dy * K.u[0];
  return Math.abs(lat) < K.half - 1.5 && sAlong > w.cap.s + 1 && sAlong < K.L + 8;
}

function watch(w) {
  // independent invariant checks after each step
  const viol = [];
  for (const b of w.balls) {
    if (!isFinite(b.x + b.y + b.vx + b.vy)) viol.push('nan');
    if (b.mode !== 'play') { b._px = undefined; continue; }
    if (!insideAllowed(b.x, b.y, b.r) && b.y < T.drainY) viol.push('outside ' + b.x.toFixed(1) + ',' + b.y.toFixed(1));
    if (inBlock(b.x, b.y)) viol.push('inblock ' + b.x.toFixed(1) + ',' + b.y.toFixed(1));
    if (Math.hypot(b.x - w.cap.x, b.y - w.cap.y) < b.r + T.captive.r - 1) viol.push('incaptive ' + b.x.toFixed(1) + ',' + b.y.toFixed(1));
    if (pastCaptive(w, b)) viol.push('pastcaptive ' + b.x.toFixed(1) + ',' + b.y.toFixed(1));
    { const S = T.sleighToy, o = w.toy, cx = Math.max(o.x - S.len / 2, Math.min(o.x + S.len / 2, b.x)); if (Math.hypot(b.x - cx, b.y - o.y) < b.r + S.rad - 1) viol.push('intoy ' + b.x.toFixed(1) + ',' + b.y.toFixed(1)); }
    if (b._px !== undefined && Math.hypot(b.x - b._px, b.y - b._py) < 10) {
      for (const s of solid) if (G.segCross(b._px, b._py, b.x, b.y, s.ax, s.ay, s.bx, s.by)) { viol.push('cross ' + s.id); break; }
    }
    b._px = b.x; b._py = b.y;
  }
  return viol;
}

if (!process.env.ONLY2)
// ---------- 1. random balls ----------
{
  let violations = 0, steps = 0, drains = 0, escapes = 0;
  const t0 = Date.now();
  const kinds = {};
  for (let i = 0; i < N; i++) {
    const w = new G.World(T);
    w.kickbackLit = rand() < 0.5;
    const [x, y] = freeSpot(T.ballR);
    const a = rand() * Math.PI * 2, v = rand() * G.PHYS.maxV;
    const b = w.addBall(x, y, Math.cos(a) * v, Math.sin(a) * v);
    let gone = false;
    w.onEvent = (type, o) => {
      if (type === 'drain') { gone = true; drains++; w.removeBall(o); }
      if (type === 'escape') { escapes++; gone = true; w.removeBall(o); }
      if (type === 'saucer') w.ejectSaucer();
    };
    const tog = [0, 0];
    w.toy.ph = rand() * 6.28;
    for (let k = 0; k < 480 * 6 && !gone; k++) {
      for (let f = 0; f < 2; f++) { tog[f] -= DT; if (tog[f] <= 0) { const on = rand() < 0.5; for (const fl of w.flippers) if (fl.group === f) fl.pressed = on; tog[f] = 0.03 + rand() * 0.35; } }
      if (w.saucer.ball && rand() < 0.01) w.ejectSaucer();
      if (w.lock.ball && rand() < 0.01) w.ejectLock();
      w.step(DT); steps++;
      const vv = watch(w);
      if (vv.length) { violations++; const key = vv[0].split(' ')[0] + ' ' + (vv[0].split(' ')[1] || ''); kinds[key] = (kinds[key] || 0) + 1; if (violations < 6) console.log('  violation', vv[0], 'ball', i); }
    }
    void b;
  }
  console.log(`[1] random balls: ${N} balls, ${(steps / 480 / 60).toFixed(1)} sim-min in ${((Date.now() - t0) / 1000).toFixed(1)} s | drains ${drains} escapes ${escapes} violations ${violations}`, kinds);
  check(escapes === 0, 'escapes in random test');
  check(violations === 0, 'invariant violations in random test');
}

// ---------- 2. max-speed shots ----------
{
  let tunnels = 0, shots = 0;
  const targets = [];
  for (const s of proto.segs) for (let u = 0.1; u < 1; u += 0.2) targets.push([s.ax + s.dx * u, s.ay + s.dy * u]);
  for (const c of proto.circles) targets.push([c.x, c.y]);
  targets.push([proto.cap.x, proto.cap.y], [T.sleighToy.x0, T.sleighToy.y], [T.sleighToy.x1, T.sleighToy.y], [T.lock.x, T.lock.y]);
  for (const f of proto.flippers) for (let u = 0; u <= 1; u += 0.25) targets.push([f.x + f.side * Math.cos(0.1) * f.len * u, f.y + Math.sin(0.1) * f.len * u]);
  for (const tg of targets) {
    for (let k = 0; k < 6; k++) {
      const w = new G.World(T);
      const a = rand() * Math.PI * 2;
      let sx = tg[0] - Math.cos(a) * 40, sy = tg[1] - Math.sin(a) * 40;
      if (!insideAllowed(sx, sy, 6) || inBlock(sx, sy) || pip(CAPV, sx, sy)) continue;
      // start must be free
      let free = true;
      for (const s of proto.segs) { let t = ((sx - s.ax) * s.dx + (sy - s.ay) * s.dy) / s.len2; t = Math.max(0, Math.min(1, t)); if (Math.hypot(sx - (s.ax + s.dx * t), sy - (s.ay + s.dy * t)) < 7) free = false; }
      for (const c of proto.circles) if (Math.hypot(sx - c.x, sy - c.y) < c.r + 6) free = false;
      for (const f of proto.flippers) if (Math.hypot(sx - f.x, sy - f.y) < f.len + 8) free = false;
      if (!free) continue;
      const b = w.addBall(sx, sy, Math.cos(a) * G.PHYS.maxV, Math.sin(a) * G.PHYS.maxV);
      w.onEvent = (type, o) => { if (type === 'drain' || type === 'escape') w.removeBall(o); if (type === 'saucer') w.ejectSaucer(); if (type === 'lock') w.ejectLock(); };
      shots++;
      for (let f = 0; f < w.flippers.length; f++) w.flippers[f].pressed = rand() < 0.5;
      for (let s = 0; s < 240; s++) { w.step(DT); const vv = watch(w); if (vv.length) { tunnels++; if (tunnels < 8) console.log('  tunnel', vv[0], 'from', sx.toFixed(1), sy.toFixed(1), 'ang', (a * 180 / Math.PI).toFixed(0), 'flips', w.flippers.map((f) => f.pressed)); break; } if (!w.balls.length) break; }
      void b;
    }
  }
  console.log(`[2] max-speed shots (${G.PHYS.maxV} px/s): ${shots} shots, tunnelling ${tunnels}`);
  check(tunnels === 0, 'tunnelling at max speed');
}

// ---------- 3. stuck-ball rescue ----------
{
  let rescued = 0, nudged = 0;
  for (let i = 0; i < 20; i++) {
    const g = new G.Game({ fx: (t) => { if (t === 'autoNudge') nudged++; if (t === 'rescue') rescued++; } });
    // a flat shelf nothing should rest on in the real table
    // even balls: a flat shelf (the nudge frees them); odd balls: a deep cup (needs the rescue)
    const mk = (ax, ay, bx, by) => ({ ax, ay, bx, by, dx: bx - ax, dy: by - ay, len2: (bx - ax) ** 2 + (by - ay) ** 2, nx: 0, ny: -1, rad: 1.5, e: 0.2, type: 'wall', id: 'shelf', active: true });
    const x0 = 100 + i, Y = 660;
    const parts = i % 2 ? [mk(x0, Y, x0 + 20, Y), mk(x0, Y - 80, x0, Y), mk(x0 + 20, Y - 80, x0 + 20, Y)] : [mk(x0 - 20, Y, x0 + 40, Y)];
    for (const shelf of parts) {
      g.w.segs.push(shelf);
      for (let x = shelf.ax - 8; x <= shelf.bx + 8; x += 4) for (let y = shelf.ay - 8; y <= shelf.by + 8; y += 4) { const c = g.w.cellAt(x, y); if (c && c.s.indexOf(shelf) < 0) c.s.push(shelf); }
    }
    g.w.balls.length = 0;
    const b = g.w.addBall(x0 + 10, 650, 0, 0);
    g.state = 'play';
    let t = 0;
    while (t < 12 && g.w.balls.includes(b) && b.y < 680) { g.update(1 / 60); t += 1 / 60; if (b.mode !== 'play') break; }
    void t;
  }
  console.log(`[3] stuck rescue: 20 balls on a flat shelf -> auto-nudges ${nudged}, rescues (moved) ${rescued}`);
  check(nudged >= 20 && rescued >= 10, 'stuck balls not handled');
}

// ---------- 4. shot map from the cradle ----------
{
  const cls = (ev) => {
    for (const e of ev) {
      if (e === 'rampTop') return 'ramp';
      if (e === 'tramTop') return 'tram';
      if (e === 'standup:R' || e === 'standup:E' || e === 'standup:N') return 'REN';
      if (e === 'bridgeTop') return 'bridge';
      if (e === 'lock') return 'lock';
      if (e === 'captiveHit') return 'snowball';
      if (e === 'saucer') return 'saucer';
      if (e === 'drop') return 'drops';
      if (e === 'orbitTop') return 'orbit';
      if (e === 'standup:K') return 'K';
      if (e.startsWith('standup')) return 'LYS';
      if (e === 'top') return 'lanes';
      if (e === 'bumper') return 'bumpers';
    }
    return 'no target';
  };
  for (const side of ['L', 'R']) {
    const counts = {};
    let n = 0;
    for (let d = 0.05; d <= 0.5; d += 0.0025) {
      const w = new G.World(T);
      const fl = w.flippers[side === 'L' ? 0 : 1];
      w.addBall(side === 'L' ? 32 : 208, 710, 0, 60);
      const ev = [];
      w.onEvent = (t, a) => {
        if (t === 'drain') { ev.push('drain'); w.removeBall(a); return; }
        if (t === 'trigger') ev.push(a); else if (t === 'rollover') { if (a.group === 'top') ev.push('top'); }
        else if (t === 'standup') ev.push('standup:' + a.id);
        else if (t !== 'hit' && t !== 'spin' && t !== 'spinStart') ev.push(t);
        if (t === 'saucer') w.ejectSaucer();
      };
      let t = 0;
      fl.pressed = true;
      while (t < 2.2 + d + 2.5 && w.balls.length) {
        if (t >= 2.2 && t < 2.2 + d) fl.pressed = false; else if (t >= 2.2 + d && t < 2.45 + d) fl.pressed = true; else if (t >= 2.45 + d) fl.pressed = false;
        w.step(DT); t += DT;
      }
      const c = cls(ev);
      counts[c] = (counts[c] || 0) + 1; n++;
    }
    const pct = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round((v / n) * 100)}% (~${Math.round((v * 2.5) / G.PHYS.timeScale)} ms)`).join(', ');
    console.log(`[4] ${side} flipper, cradle -> drop -> flip, delay 50..500 ms, first target within 2.5 s: ${pct}`);
  }
}
console.log(fails ? `${fails} FAILURE(S)` : 'ALL PHYSICS CHECKS PASSED');
process.exit(fails ? 1 : 0);
