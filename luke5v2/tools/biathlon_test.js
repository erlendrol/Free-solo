'use strict';
// Node tests for SKISKYTING (pure logic): the course and its time scaling, the body (no NaN, sane speeds, heart rate,
// the reserve), the range (sway grows with the pulse, the held breath settles it), the shooting skill gradient
// (random < novice < good < expert, prone and standing, three pulses), the rivals' race (realistic times, spreads,
// shooting, range times, determinism, levels), whole player races driven by bots on both control schemes (skill
// gradient, game time, no-input completes), and the scheme comparison that chose STAV.
// usage: node luke5v2/tools/biathlon_test.js [n=80]
const load = require('./load.js');
const G = load(['biathlon_course.js', 'biathlon_sim.js']);
const BI = G.BI;
const N = +(process.argv[2] || 80);
let fails = 0, oks = 0;
const ok = (c, msg) => { if (c) { oks++; console.log('  ok   ' + msg); } else { fails++; console.log('  FAIL ' + msg); } };
const fin = (v) => typeof v === 'number' && isFinite(v);
const T = (s) => BI.fmtTime(s);
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

console.log('course');
const C = BI.makeCourse();
for (const k in C.paths) {
  const P = C.paths[k];
  let nan = false;
  for (let i = 0; i < P.n; i++) if (![P.x[i], P.y[i], P.z[i], P.grade[i], P.curv[i]].every(fin)) nan = true;
  ok(!nan && P.len > 10, `${k}: ${P.len.toFixed(1)} m on screen = ${P.real.toFixed(0)} m real (x${P.D.toFixed(2)}), finite`);
}
let gmax = 0, gmin = 0, up = 0;
for (let i = 1; i < C.lap.n; i++) { gmax = Math.max(gmax, C.lap.grade[i]); gmin = Math.min(gmin, C.lap.grade[i]); up += Math.max(0, C.lap.y[i] - C.lap.y[i - 1]); }
const climbReal = up / BI.VEX * C.lap.D;
ok(gmax > 0.1 && gmax < 0.19 && gmin < -0.07 && gmin > -0.16, `lap gradients ${(gmin * 100).toFixed(1)} % .. ${(gmax * 100).toFixed(1)} % (physics; drawn ${BI.VEX}x steeper)`);
ok(climbReal > 60 && climbReal < 140, `lap climb ${climbReal.toFixed(0)} m real per lap`);
const race0 = new BI.Race({ seed: 1, level: 'middels' });
const L = race0.LEN;
const total = L.start + 3 * L.lap + 2 * (L.in + L.out + L.exit) + L.finish;
ok(Math.abs(total - 10000) < 5, `race distance ${total.toFixed(0)} m (start + 3 laps + 2 range lanes + finish), each miss +${L.loop.toFixed(0)} m`);

console.log('body');
{
  const r = G.RNG(5);
  let bad = false, vmax = 0;
  const B = new BI.Body({});
  for (let i = 0; i < 20000; i++) {
    const g = (r() - 0.5) * 0.3, e = r() < 0.2 ? 0 : r() * 1.6;
    B.step(0.05, g, (r() - 0.5) * 0.2, e, r(), r() < 0.3 ? 1 : 0, r() < 0.01 ? r() * 20 : null);
    if (![B.v, B.hr, B.W].every(fin) || B.v < 0 || B.hr < 50 || B.hr > 192 || B.W < 0 || B.W > B.W0 + 1) bad = true;
    vmax = Math.max(vmax, B.v);
  }
  ok(!bad && vmax < 25, `20 000 random steps: no NaN, speed 0..${vmax.toFixed(1)} m/s, pulse and reserve in range`);
  const steady = (g, e, tuck, secs) => { const b = new BI.Body({}); for (let i = 0; i < (secs || 200) * 20; i++) b.step(0.05, g, 0, e, 1, tuck); return b; };
  const flatC = steady(0, BI.E_CRUISE), flatA = steady(0, BI.E_ATTACK, 0, 30), climbC = steady(0.1, BI.E_CRUISE), climbA = steady(0.1, BI.E_ATTACK, 0, 30), down = steady(-0.08, 0, 1), downP = steady(-0.08, BI.E_CRUISE, 0);
  ok(flatC.v > 6 && flatC.v < 8.5, `flat at race pace ${flatC.v.toFixed(2)} m/s (${(flatC.v * 3.6).toFixed(1)} km/h), pulse ${flatC.hr.toFixed(0)}`);
  ok(climbC.v > 2.6 && climbC.v < 4.2 && climbA.v > climbC.v * 1.15, `10 % climb: race pace ${climbC.v.toFixed(2)} m/s, attack ${climbA.v.toFixed(2)} m/s (+${((climbA.v / climbC.v - 1) * 100).toFixed(0)} %; on the flat only +${((flatA.v / flatC.v - 1) * 100).toFixed(0)} %: climbs are where effort pays)`);
  ok(down.v > 11 && down.v > downP.v - 0.3, `8 % descent: tuck ${down.v.toFixed(1)} m/s vs pushing upright ${downP.v.toFixed(1)} m/s`);
  // the reserve: how long an attack lasts, how fast it comes back
  const b = new BI.Body({}); let t = 0;
  while (b.W > 0 && t < 600) { b.step(0.05, 0.08, 0, BI.E_ATTACK, 1, 0); t += 0.05; }
  const b2 = new BI.Body({}); b2.W = 0; let t2 = 0; while (b2.wf < 0.5 && t2 < 900) { b2.step(0.05, -0.06, 0, 0, 1, 1); t2 += 0.05; }
  ok(t > 60 && t < 220, `attack on a climb empties the reserve in ${t.toFixed(0)} s real; gliding refills half in ${t2.toFixed(0)} s real`);
  const h = new BI.Body({}); for (let i = 0; i < 2400; i++) h.step(0.05, 0.02, 0, BI.E_CRUISE, 1, 0);
  const hr1 = h.hr; for (let i = 0; i < 600; i++) h.step(0.05, -0.05, 0, 0, 1, 1);
  ok(hr1 > 160 && hr1 < 185 && h.hr < hr1 - 25, `pulse at race pace ${hr1.toFixed(0)} bpm, after 30 s tuck ${h.hr.toFixed(0)} bpm`);
}

console.log('range: sway vs pulse');
{
  const sway = (pos, hr, hold) => {
    const R = new BI.Range({ pos, hr, wf: 0.7, rng: G.RNG(hr + (hold ? 1 : 0)), wind: { mean: 0, gust: 0 }, setup: 0 });
    R.hrRest = hr;   // keep the pulse for the measurement
    // free: the sway around the aim; held: the shaking within each held breath (the frozen breath offset is
    // corrected with the finger, so it does not count)
    const sets = [[]];
    for (let i = 0; i < 60 * 40; i++) {
      if (hold && !R.holding && R.breatheT <= 0) { R.hold(true); sets.push([]); }
      if (hold && R.holdT > 3) R.cancel();
      R.step(1 / 60);
      if (!hold || R.holding) sets[sets.length - 1].push([R.view[0] - R.aim[0], R.view[1] - R.aim[1]]);
    }
    const vs = [];
    for (const xs of sets) {
      if (xs.length < 30) continue;
      const mx = mean(xs.map((q) => q[0])), my = mean(xs.map((q) => q[1]));
      for (const q of xs) vs.push((q[0] - mx) ** 2 + (q[1] - my) ** 2);
    }
    return Math.sqrt(mean(vs));
  };
  for (const pos of ['prone', 'standing']) {
    const a = sway(pos, 110, false), b = sway(pos, 150, false), c = sway(pos, 185, false), hb = sway(pos, 150, true), hc = sway(pos, 185, true);
    ok(a < b && b < c, `${pos}: free sway ${a.toFixed(1)} / ${b.toFixed(1)} / ${c.toFixed(1)} mm at 110 / 150 / 185 bpm`);
    ok(hb < b * 0.85, `${pos}: holding the breath (first 3 s) ${hb.toFixed(1)} mm at 150, ${hc.toFixed(1)} mm at 185`);
  }
  const R = new BI.Range({ pos: 'prone', hr: 120, rng: G.RNG(3), setup: 0 });
  R.hold(true); let starve = false; for (let i = 0; i < 60 * 12; i++) { R.step(1 / 60); if (!R.holding) { starve = true; break; } }
  ok(starve && R.cancels === 1, `held breath runs out (forced breath after ${R.t.toFixed(1)} s, no shot)`);
}

console.log('shooting skill gradient (' + N + ' stages per cell)');
const grid = {};
for (const pos of ['prone', 'standing']) for (const hr of [120, 150, 178]) {
  const row = [];
  for (const lv of ['random', 'novice', 'good', 'expert']) {
    let hits = 0, shots = 0, time = 0;
    for (let i = 0; i < N; i++) { const r = G.RNG(i * 31 + hr + (pos === 'prone' ? 0 : 999)); const R = BI.botStage({ pos, hr, wf: 0.6, wind: { mean: (r() - 0.5) * 4, gust: 0.6 } }, lv, r, 0.5); hits += R.shots.filter((s) => s.hit).length; shots += R.shots.length; time += R.t; }
    grid[pos + hr + lv] = hits / shots;
    row.push(`${lv} ${(100 * hits / shots).toFixed(0)} % ${(time / N).toFixed(0)} s`);
  }
  console.log(`    ${pos.padEnd(8)} ${hr} bpm: ` + row.join(' | '));
}
for (const pos of ['prone', 'standing']) {
  const g = (lv) => grid[pos + 150 + lv];
  ok(g('random') + 0.12 < g('novice') && g('novice') + 0.12 < g('good') && g('good') + 0.04 < g('expert'), `${pos} at 150 bpm: random < novice < good < expert, clearly apart`);
  ok(grid[pos + 178 + 'good'] < grid[pos + 120 + 'good'] - 0.05, `${pos}: a good shooter loses ${((grid[pos + 120 + 'good'] - grid[pos + 178 + 'good']) * 100).toFixed(0)} points from 120 to 178 bpm (pacing matters)`);
}

console.log('rivals');
{
  const res = [];
  for (const seed of [3, 11, 27]) {
    const race = new BI.Race({ seed, level: 'middels' });
    const R = race.field.filter((A) => !A.player);
    const ts = R.map((A) => A.total).sort((a, b) => a - b);
    const finite = R.every((A) => fin(A.total) && A.timeline.every((q) => q.every(fin)));
    const pr = mean(R.map((A) => 5 - A.misses[0])) / 5, st = mean(R.map((A) => 5 - A.misses[1])) / 5;
    const rtP = mean(R.map((A) => A.rangeT[0])), rtS = mean(R.map((A) => A.rangeT[1]));
    const mono = R.every((A) => A.splits.l1m < A.splits.s1 && A.splits.s1 < A.splits.l2m && A.splits.l2m < A.splits.s2 && A.splits.s2 < A.splits.l3m && A.splits.l3m < A.splits.fin);
    const lanes = race.lanesUsed[0].every((a, i, arr) => arr.every((b, j) => i === j || a.lane !== b.lane || a.t1 <= b.t0 || b.t1 <= a.t0));
    res.push({ ts, pr, st });
    console.log(`    seed ${seed}: winner ${T(ts[0])}, 10th ${T(ts[9])}, last ${T(ts[ts.length - 1])}; prone ${(pr * 100).toFixed(0)} %, standing ${(st * 100).toFixed(0)} %; mat time prone ${rtP.toFixed(1)} s, standing ${rtS.toFixed(1)} s`);
    ok(finite && mono && lanes, `seed ${seed}: all finite, splits in order, no two athletes on one lane at once`);
    ok(ts[0] > 22.5 * 60 && ts[0] < 26.5 * 60 && ts[ts.length - 1] - ts[0] > 120 && ts[ts.length - 1] - ts[0] < 420, `seed ${seed}: winner ${T(ts[0])}, field spread ${T(ts[ts.length - 1] - ts[0])}`);
    ok(pr > 0.78 && pr < 0.97 && st > 0.65 && st < 0.93 && st < pr + 0.02, `seed ${seed}: rivals shoot ${(pr * 100).toFixed(0)} % prone, ${(st * 100).toFixed(0)} % standing`);
    ok(rtP > 18 && rtP < 40 && rtS > 15 && rtS < 36, `seed ${seed}: mat times prone ${rtP.toFixed(1)} s, standing ${rtS.toFixed(1)} s`);
  }
  const a = new BI.Race({ seed: 11 }), b = new BI.Race({ seed: 11 });
  ok(a.field.every((A, i) => A.player || A.total === b.field[i].total), 'same seed = same race (deterministic)');
  const lv = {};
  for (const l of ['lett', 'middels', 'vanskelig']) lv[l] = mean([5, 6, 7].map((s) => { const r = new BI.Race({ seed: s, level: l }); return r.field.filter((A) => !A.player).map((A) => A.total).sort((x, y) => x - y)[2]; }));
  ok(lv.lett > lv.middels + 15 && lv.middels > lv.vanskelig + 10, `3rd place: lett ${T(lv.lett)}, middels ${T(lv.middels)}, vanskelig ${T(lv.vanskelig)}`);
}

console.log('player races (bots on the controls)');
const races = {};
for (const scheme of ['stav', 'drag']) {
  for (const lv of ['random', 'novice', 'good', 'expert']) {
    const tot = [], game = [], hrIn = [], miss = [];
    let nan = false;
    for (const seed of [21, 22, 23]) {
      const o = BI.botRace({ seed, ski: lv, shoot: lv === 'random' ? 'random' : lv, scheme });
      if (!fin(o.P.total)) nan = true;
      tot.push(o.P.total); game.push(o.game); hrIn.push(...o.hrIn); miss.push(o.P.misses[0] + o.P.misses[1]);
      const rank = o.race.results().find((r) => r.A.player).rank;
      races[scheme + lv] = (races[scheme + lv] || []).concat([rank]);
    }
    races[scheme + lv + 't'] = mean(tot);
    console.log(`    ${scheme} ${lv.padEnd(7)}: ${T(mean(tot))} real (${(mean(game) / 60).toFixed(2)} min of play, x${(mean(tot) / mean(game)).toFixed(1)}), misses ${mean(miss).toFixed(1)}, pulse into the range ${mean(hrIn).toFixed(0)}, places ${races[scheme + lv].join('/')}`);
    ok(!nan, `${scheme} ${lv}: finishes, finite`);
    if (lv === 'good') ok(mean(game) > 4 * 60 && mean(game) < 6.6 * 60 && mean(tot) > 24 * 60 && mean(tot) < 30 * 60, `${scheme} good: ${T(mean(tot))} real in ${(mean(game) / 60).toFixed(1)} min of play`);
  }
}
ok(races.stavrandomt > races.stavnovicet && races.stavnovicet > races.stavgoodt + 30 && races.stavgoodt > races.stavexpertt + 20, 'STAV: random > novice > good > expert (times clearly apart)');
{
  // the scheme comparison with the same (expert) shooter, so only the skiing differs
  const sk = {};
  for (const scheme of ['stav', 'drag']) for (const lv of ['novice', 'good', 'expert']) sk[scheme + lv] = mean([31, 32, 33, 34].map((seed) => { const o = BI.botRace({ seed, ski: lv, shoot: 'expert', scheme }); return o.P.total - o.P.rangeT[0] - o.P.rangeT[1] - (o.P.misses[0] + o.P.misses[1]) * 28; }));
  for (const scheme of ['stav', 'drag']) console.log(`    ski time only, ${scheme}: novice ${T(sk[scheme + 'novice'])}, good ${T(sk[scheme + 'good'])}, expert ${T(sk[scheme + 'expert'])}`);
  const sp = (s) => sk[s + 'novice'] - sk[s + 'expert'];
  ok(sp('stav') > sp('drag') * 1.15 && (sk.stavgood - sk.stavexpert) > 2 * (sk.draggood - sk.dragexpert), `scheme choice: novice-to-expert ski spread STAV ${T(sp('stav'))} vs DRAG ${T(sp('drag'))}; STAV good -> expert ${T(sk.stavgood - sk.stavexpert)}, DRAG ${T(sk.draggood - sk.dragexpert)} (the higher ceiling)`);
}
{
  // no input on the skis (only the range is shot by a bot): the skier still gets round
  const race = new BI.Race({ seed: 4 });
  race.clock = race.player.start; race.start();
  const P = race.player, r = G.RNG(1);
  let sb = null, t = 0;
  while (!race.finished && t < 4 * 3600) { if (P.state === 'mat') { if (!sb) sb = new BI.ShootBot('good', r); sb.act(1 / 30, race.range); } else sb = null; race.step(1 / 30, P.state === 'ski' ? { e: 0, eta: 1, tuck: 1 } : null); t += 1 / 30; }
  ok(race.finished && fin(P.total), `no input on the skis still finishes (${T(P.total)} real, the skier shuffles on the climbs)`);
}

console.log(`\n${oks} ok, ${fails} failed`);
console.log(fails ? 'SOME FAILED' : 'ALL OK');
process.exit(fails ? 1 : 0);
