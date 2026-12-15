'use strict';
// Driving simulation: unit checks (acceleration, top speed, brakes, snow bank, bends, crash, slipstream,
// gearbox and revs, EV, manual shifting, fork, snapshot), then bots on both trips with every car:
// the 'good' bot must get home on every seed with a margin on every leg (that is what the leg times are
// calibrated against), the 'lazy' bot must at least finish leg 1. Prints leg-time statistics.
// usage: node luke4/tools/sim_test.js [seeds per car and route = 6]
const load = require('./load.js');
const G = load();
const SEEDS = +(process.argv[2] || 6);
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('  FAIL ' + m); } };
const kmh = (v) => v * 3.6;
const straight = (d) => { d.track.curve.fill(0); d.track.y.fill(0); };
const mk = (o) => new G.Drive(Object.assign({ legs: ['oslo'], mode: 'free', traffic: false, state: 'run', single: true }, o));

// ---------- acceleration, top speed, revs ----------
const accel = {};
for (const c of G.CARS) {
  const d = mk({ car: c.id, legs: ['trondheim'] }); straight(d);
  let t = 0, t100 = 0, t200 = 0, rpmBad = 0, nan = 0, gears = new Set();
  while (t < 55) {
    d.step(1 / 60); t += 1 / 60;
    if (!t100 && kmh(d.p.v) >= 100) t100 = t;
    if (!t200 && kmh(d.p.v) >= 200) t200 = t;
    if (!c.ev && (d.p.rpm < c.idle * 0.9 || d.p.rpm > c.limiter + 100)) rpmBad++;
    if (!isFinite(d.p.v) || !isFinite(d.p.rpm)) nan++;
    gears.add(d.p.gear);
  }
  accel[c.id] = { t100, t200, top: kmh(d.p.v), gears: gears.size };
  ok(nan === 0, c.id + ': NaN');
  ok(t100 > 2 && t100 < 6.5, c.id + ': 0-100 ' + t100.toFixed(1));
  ok(t200 > 5 && t200 < 15, c.id + ': 0-200 ' + t200.toFixed(1));
  if (c.ev) ok(accel[c.id].top <= 251 && accel[c.id].top > 245, c.id + ': top ' + accel[c.id].top.toFixed(0));
  else ok(accel[c.id].top > 265 && accel[c.id].top < 310, c.id + ': top ' + accel[c.id].top.toFixed(0));
  ok(rpmBad === 0, c.id + ': revs out of range ' + rpmBad);
  ok(c.ev ? gears.size === 1 : gears.size === c.gears.length, c.id + ': used gears ' + gears.size);
  // the speed at the limiter in each gear increases gear by gear
  if (!c.ev) { let last = 0; for (const g of c.gears) { const v = c.limiter / 60 * 2 * Math.PI * c.r / (g * c.final); ok(v > last, c.id + ': gear spread'); last = v; } }
}
// ---------- brakes ----------
for (const c of G.CARS) {
  const d = mk({ car: c.id }); straight(d);
  d.p.v = 200 / 3.6; d.input.brake = 1;
  const z0 = d.p.z; let t = 0;
  while (d.p.v > 0.5 && t < 20) { d.step(1 / 60); t += 1 / 60; }
  ok(d.p.z - z0 < 230 && d.p.z - z0 > 120, c.id + ': braking 200-0 in ' + (d.p.z - z0).toFixed(0) + ' m');
  ok(c.ev || d.p.gear <= 2, c.id + ': auto box shifted down when braking (gear ' + d.p.gear + ')');
}
// ---------- snow bank, bends, crash, slipstream ----------
{
  const d = mk({ car: 'jerv' }); straight(d);
  d.p.v = 250 / 3.6; d.p.x = d.track.halfW[0] + 1.2;
  for (let k = 0; k < 240; k++) d.step(1 / 60);
  ok(kmh(d.p.v) < 120, 'snow bank slows from 250 to ' + kmh(d.p.v).toFixed(0) + ' in 4 s');
  ok(Math.abs(d.p.x) <= d.track.halfW[0] + 4.3, 'the bank holds the car');
}
{
  const d = mk({ car: 'falk' }); d.track.curve.fill(1 / 500); d.track.y.fill(0);
  d.p.v = 200 / 3.6; d.p.x = 0;
  for (let k = 0; k < 120; k++) d.step(1 / 60);
  ok(d.p.x < -2, 'a right bend pushes a car without steering out to the left (x ' + d.p.x.toFixed(1) + ')');
  const d2 = mk({ car: 'falk' }); d2.track.curve.fill(1 / 500); d2.track.y.fill(0);
  d2.p.v = 200 / 3.6; d2.p.x = 0;
  for (let k = 0; k < 240; k++) { d2.input.steer = d2.p.x < 0.3 ? 1 : 0; d2.step(1 / 60); }
  ok(Math.abs(d2.p.x) < 1.5, 'steering into the bend holds the line (x ' + d2.p.x.toFixed(1) + ')');
  const d3 = mk({ car: 'falk' }); d3.track.curve.fill(1 / 250); d3.track.y.fill(0);
  d3.p.v = 280 / 3.6;
  for (let k = 0; k < 120; k++) { d3.input.steer = 1; d3.step(1 / 60); }
  ok(kmh(d3.p.v) < 260 && d3.p.slide > 0.2, 'too fast for a tight bend: the car slides and scrubs speed (' + kmh(d3.p.v).toFixed(0) + ' km/h, slide ' + d3.p.slide.toFixed(2) + ')');
}
{
  const d = mk({ car: 'orn', traffic: true }); straight(d);
  d.traffic.length = 0; d.trafficOn = false;
  d.p.v = 200 / 3.6;
  d.traffic.push(d.mkCar('car', d.p.z + 30, d.track.lanes[0] - 1, 80 / 3.6, false));
  d.p.x = d.traffic[0].x;
  let crashed = false;
  for (let k = 0; k < 120; k++) { d.step(1 / 60); for (const e of d.events) if (e.type === 'crash') crashed = true; d.events.length = 0; }
  ok(crashed && kmh(d.p.v) < 150, 'rear-ending a car spins us and costs speed (' + kmh(d.p.v).toFixed(0) + ')');
}
{
  const run = (slip) => {
    const d = mk({ car: 'stille', traffic: true }); straight(d); d.trafficOn = false; d.traffic.length = 0;
    d.p.v = 150 / 3.6;
    const lane = d.track.lanes[0] - 1;
    const tr = d.mkCar('truck', d.p.z + 20, lane, 150 / 3.6, false); tr.v0 = 150 / 3.6;
    if (slip) d.traffic.push(tr);
    d.p.x = tr.x;
    let on = 0;
    for (let k = 0; k < 60; k++) { if (slip) { tr.z = d.p.z + 20; } d.step(1 / 60); if (d.p.slip) on++; d.events.length = 0; }
    return { v: d.p.v, on };
  };
  const a = run(false), b = run(true);
  ok(b.on > 30 && b.v > a.v, 'slipstream behind a truck (' + kmh(a.v).toFixed(1) + ' -> ' + kmh(b.v).toFixed(1) + ' km/h)');
}
// ---------- catch-up in a race on several devices (G.DRIVE_CU) ----------
{
  const say = (c, m) => { ok(c, m); if (c) console.log('  ok   ' + m); };
  // top speed on the flat with one other car that stays a fixed distance ahead (+) or behind (-); 'gone' = over the line
  const top = (car, off, gone) => {
    const d = mk({ car }); straight(d);
    for (let k = 0; k < 60 * 50; k++) {
      if (off != null) d.others = [{ i: 1, z: d.p.z + off, x: 3, v: d.p.v, side: d.side, gone: !!gone }];
      d.step(1 / 60);
    }
    return kmh(d.p.v);
  };
  const lines = [];
  let fine = true;
  for (const c of G.CARS) {
    const alone = top(c.id), back = top(c.id, 400), front = top(c.id, -400), done = top(c.id, 400, true);
    lines.push(`${c.id} ${alone.toFixed(0)} / ${back.toFixed(0)} / ${front.toFixed(0)}`);
    if (!(back > alone * 1.04 && front < alone * 0.99 && Math.abs(done - alone) < 0.5)) fine = false;
  }
  say(fine, 'catch-up: top speed alone / far behind the leader / far in the lead: ' + lines.join(', ') + ' km/h (a car over the line counts for nothing)');
  say(mk({ car: 'jerv' }).catchup() === 0, 'catch-up: none when driving alone');
  // two equal cars, the 'good' bot in both; one spins at 15 s: back on the other's tail within half a minute (alone: never)
  const crash = (cu) => {
    const keep = Object.assign({}, G.DRIVE_CU);
    if (!cu) Object.assign(G.DRIVE_CU, { back: 0, push: 0, lead: 0, hold: 0 });
    const ds = [0, 1].map((i) => {
      const d = new G.Drive({ mode: 'free', legs: ['mjosa'], car: 'jerv', seed: 4242, traffic: false, state: 'run' });
      const T = d.track; d.p.z = T.legStart[0] * G.SEG + 22; const si = T.seg(d.p.z);
      d.p.x = T.laneX(si, T.lanes[si] + T.opp[si] - 1 - i); d.lastSeg = si; d.seat = i;
      return d;
    });
    const bots = ds.map((d, i) => new G.Bot(d, { skill: 'good', seed: 77 + i }));
    let t = 0, lost = 0, back = null;
    while (t < 60) {
      const cars = ds.map((d, i) => ({ i, z: d.p.z, x: d.p.x, v: d.p.v, side: d.side, gone: false }));
      ds.forEach((d, i) => { d.others = cars.filter((c) => c.i !== i); bots[i].update(1 / 60); d.step(1 / 60); d.events.length = 0; });
      t += 1 / 60;
      if (Math.abs(t - 15) < 1 / 120) ds[1].crash(0, 'rear');
      if (t > 15) { const g = ds[0].p.z - ds[1].p.z; lost = Math.max(lost, g); if (back == null && t > 18 && g < 30) back = t - 15; }
    }
    Object.assign(G.DRIVE_CU, keep);
    return { lost, back };
  };
  const cOn = crash(true), cOff = crash(false);
  say(cOn.back != null && cOn.back < 35 && cOff.back == null, `catch-up: a spin costs ${cOff.lost.toFixed(0)} m for good without it; with it ${cOn.lost.toFixed(0)} m, back within 30 m after ${cOn.back == null ? 'never' : cOn.back.toFixed(1) + ' s'}`);
  // a CPU driver gets past another player's car instead of queueing behind it
  const d = mk({ car: 'orn', legs: ['trondheim'] }); straight(d);
  const T = d.track, si = T.seg(d.p.z), lane = T.laneX(si, T.lanes[si] + T.opp[si] - 1);
  d.p.x = lane; d.p.v = 200 / 3.6; d.seat = 0;
  const bot = new G.Bot(d, { skill: 'good', seed: 3 });
  const o = { i: 1, z: d.p.z + 60, x: lane, v: 150 / 3.6, side: d.side, gone: false };
  let passT = null, bumps = 0;
  for (let k = 0; k < 60 * 15 && passT == null; k++) {
    o.z += o.v / 60; d.others = [o];
    bot.update(1 / 60); d.step(1 / 60);
    for (const e of d.events) if (e.type === 'hit' && e.kind === 'player') bumps++;
    d.events.length = 0;
    if (d.p.z > o.z + 8) passT = k / 60;
  }
  say(passT != null && bumps === 0, `the 'good' bot overtakes another player's car (${passT == null ? 'never' : passT.toFixed(1) + ' s'}, ${bumps} bumps)`);
}
// ---------- manual gearbox ----------
{
  const d = mk({ car: 'jerv', gearbox: 'manual' }); straight(d);
  for (let k = 0; k < 300; k++) d.step(1 / 60);
  ok(d.p.gear === 1 && d.p.rpm > 7000, 'manual: stays in 1st on the limiter');
  let lim = 0;
  for (let k = 0; k < 60; k++) { d.step(1 / 60); for (const e of d.events) if (e.type === 'limiter') lim++; d.events.length = 0; }
  ok(lim > 3, 'manual: the limiter cuts in (' + lim + ')');
  d.input.up = true; d.step(1 / 60);
  ok(d.p.gear === 2, 'manual: shift up');
  for (let k = 0; k < 120; k++) d.step(1 / 60);
  d.p.v = 160 / 3.6; d.input.down = true; d.events.length = 0; d.step(1 / 60);
  ok(d.p.gear === 2 && d.events.some((e) => e.type === 'deny'), 'manual: a downshift that would over-rev is refused');
}
// ---------- fork and snapshot ----------
for (const side of [-1, 1]) {
  const d = new G.Drive({ route: 'e6', car: 'jerv', seed: 11 });
  const bot = new G.Bot(d, { skill: 'good', side });
  let t = 0;
  while (t < 200 && d.legIdx === 0 && d.state !== 'timeup') { bot.update(1 / 60); d.step(1 / 60); t += 1 / 60; d.events.length = 0; }
  ok(d.route === (side < 0 ? 'e6' : 'rv3') && d.chosen, 'fork: side ' + side + ' -> ' + d.route);
  const s = d.snapshot();
  const d2 = G.Drive.fromSnapshot(JSON.parse(JSON.stringify(s)));
  ok(Math.abs(d2.p.z - d.p.z) < 0.01 && Math.abs(d2.timeLeft - d.timeLeft) < 0.01 && d2.route === d.route && d2.legIdx === d.legIdx, 'snapshot restores position, time, route and leg');
}

// ---------- bots on the whole trip ----------
const limits = {};
for (const id of G.LEG_ORDER) limits[id] = G.LEGS[id].time;
const legT = {}, lazyLeg1 = [], trips = [];
let nanAll = 0, notHome = 0, minMargin = 1e9, minMarginAt = '';
for (const r of G.ROUTES) for (const c of G.CARS) for (let s = 0; s < SEEDS; s++) {
  // good bot: the whole trip
  const d = new G.Drive({ route: 'e6', car: c.id, seed: 1000 + s * 77 + c.id.length });
  const bot = new G.Bot(d, { skill: 'good', side: r.id === 'e6' ? -1 : 1, seed: s + 1 });
  let t = 0;
  while (t < 900 && d.state !== 'done' && d.state !== 'timeup') {
    bot.update(1 / 60); d.step(1 / 60); t += 1 / 60;
    if (!isFinite(d.p.z) || !isFinite(d.p.x) || !isFinite(d.p.v)) { nanAll++; break; }
    d.events.length = 0;
  }
  if (d.state !== 'done') { notHome++; console.log('  not home: ' + r.id + ' ' + c.id + ' seed ' + s + ' state ' + d.state + ' leg ' + d.legIdx + ' z ' + d.p.z.toFixed(0)); }
  d.legTimes.forEach((lt, k) => {
    const id = d.track.legIds[k];
    (legT[id] = legT[id] || []).push(lt);
    const m = limits[id] / lt - 1;
    if (m < minMargin) { minMargin = m; minMarginAt = id + ' ' + c.id + ' seed ' + s; }
  });
  trips.push({ route: d.route, car: c.id, t: d.elapsed, clock: d.clock(), hits: d.hits, home: d.state === 'done' });
  // lazy bot: leg 1 only
  if (r.id === 'e6') {
    const d2 = new G.Drive({ route: 'e6', car: c.id, seed: 2000 + s * 31 });
    const lb = new G.Bot(d2, { skill: 'lazy', seed: s + 7 });
    let t2 = 0;
    while (t2 < 300 && d2.legIdx === 0 && d2.state === 'run' || (t2 < 5)) { lb.update(1 / 60); d2.step(1 / 60); t2 += 1 / 60; d2.events.length = 0; }
    lazyLeg1.push({ car: c.id, ok: d2.legIdx > 0, t: d2.legTimes[0], hits: d2.hits, left: d2.timeLeft });
  }
}
const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
console.log('acceleration: ' + G.CARS.map((c) => `${c.id} 0-100 ${accel[c.id].t100.toFixed(1)} s, 0-200 ${accel[c.id].t200.toFixed(1)} s, top ${accel[c.id].top.toFixed(0)} km/h`).join(' | '));
console.log('leg times (good bot, all cars): limit / p50 / p90 / max -> margin at max');
for (const id of G.LEG_ORDER) {
  const a = legT[id] || [];
  if (!a.length) { ok(false, id + ': never driven'); continue; }
  const mx = Math.max(...a);
  console.log(`  ${id.padEnd(13)} ${String(limits[id]).padStart(3)} s  ${q(a, 0.5).toFixed(1)}  ${q(a, 0.9).toFixed(1)}  ${mx.toFixed(1)}  -> ${((limits[id] / mx - 1) * 100).toFixed(0)} %  (n=${a.length})`);
  ok(limits[id] / q(a, 0.9) - 1 >= 0.08, id + ': less than 8 % margin over the p90 of the good bot');
  ok(limits[id] / q(a, 0.5) - 1 <= 0.4, id + ': more than 40 % slack over the median (too easy)');
}
const byCar = {};
for (const tr of trips) (byCar[tr.car] = byCar[tr.car] || []).push(tr.t);
console.log('trip time by car (p50): ' + Object.entries(byCar).map(([k, v]) => k + ' ' + q(v, 0.5).toFixed(0) + ' s').join(', '));
console.log('arrival clock p50/max: ' + G.fmtClock ? '' : '');
const clk = trips.filter((t) => t.home).map((t) => t.clock);
const fm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');
console.log('arrival at home: p50 ' + fm(q(clk, 0.5)) + ', latest ' + fm(Math.max(...clk)) + '; crashes per trip p50 ' + q(trips.map((t) => t.hits), 0.5));
ok(Math.max(...clk) < 24 * 60, 'everyone home before midnight');
ok(nanAll === 0, 'no NaN on the trips');
ok(notHome === 0, notHome + ' good-bot trips did not get home');
const lz = lazyLeg1.filter((x) => x.ok).length;
console.log('lazy bot, leg 1: ' + lz + '/' + lazyLeg1.length + ' finished, time p50 ' + q(lazyLeg1.filter((x) => x.ok).map((x) => x.t), 0.5).toFixed(1) + ' s, time left p50 ' + q(lazyLeg1.map((x) => x.left), 0.5).toFixed(1) + ' s, crashes p50 ' + q(lazyLeg1.map((x) => x.hits), 0.5));
ok(lz === lazyLeg1.length, 'the lazy bot finishes leg 1 every time');
console.log('smallest margin of the good bot: ' + (minMargin * 100).toFixed(1) + ' % (' + minMarginAt + ')');
console.log(fails ? fails + ' FAILED' : 'sim_test ALL OK');
process.exit(fails ? 1 : 0);
