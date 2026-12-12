'use strict';
// Node tests for the four event simulations and their bots.
// usage: node luke5/tools/sim_test.js [n=200]
const G = require('./load.js')();
const N = +(process.argv[2] || 200);
const DT = 1 / 120;
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };
const fin = (v) => typeof v === 'number' && isFinite(v);
const q = (a, f) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * f))]; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1), f2 = (v) => v.toFixed(2);

// ================= SKIHOPP =================
console.log('SKIHOPP');
const H = G.HILL;
ok(H.kX > 60 && H.kX < 120 && H.hsX > H.kX, `hill: K at x ${f1(H.kX)} m, HS at x ${f1(H.hsX)} m`);
{ let mono = true; for (let i = 1; i < H.ld.length; i++) if (!(H.ld[i] > H.ld[i - 1]) || !fin(H.ly[i])) mono = false; ok(mono, 'hill profile finite, distance increasing'); }
function jump(o) {
  const s = new G.HoppSim({ seed: o.seed || 1, startDelay: 0.2 });
  let pressed = false, t = 0;
  while (s.phase !== 'done' && t < 40) {
    if (o.bot) o.bot.update(DT);
    else {
      if (o.take != null && !pressed) {
        const te = s.phase === 'inrun' ? s.timeToEdge() : -(s.t - (s.tEdge || s.t));
        if ((s.phase === 'inrun' && te > 0 && te <= -o.take + DT) || (o.take > 0 && s.phase === 'air' && s.tEdge != null && s.t - s.tEdge >= o.take)) { s.press(); pressed = true; s.release(); }
      }
      if (o.a != null && s.phase === 'air' && s.tJump != null) { s.a = o.a; s.w = 0; s.gust = 0; s.gustImp = 0; }
      if (o.land != null && s.phase === 'air' && s.flightT > 1 && s.timeToTouch() <= o.land && s.t - s.lastPress > 0.8) { s.press(); s.release(); }
    }
    s.update(DT); t += DT;
  }
  return s;
}
{
  const perfect = jump({ take: -0.004, a: 0.66, land: 0.25, seed: 3 }), early = jump({ take: -0.15, a: 0.66, land: 0.25, seed: 3 }), late = jump({ take: 0.12, a: 0.66, land: 0.25, seed: 3 }), none = jump({ a: 0.66, land: 0.25, seed: 3 });
  ok(perfect.result.dist > early.result.dist && perfect.result.dist > late.result.dist && early.result.dist > none.result.dist - 5, `take-off timing: on the edge ${perfect.result.dist} m > 0.15 s early ${early.result.dist} / 0.12 s late ${late.result.dist} > no press ${none.result.dist}`);
  ok(perfect.result.takeoffQ > 0.9 && early.result.takeoffQ < 0.4, `take-off quality ${f2(perfect.result.takeoffQ)} vs early ${f2(early.result.takeoffQ)}`);
  const up = jump({ take: -0.004, a: 0.25, land: 0.25, seed: 3 }), dive = jump({ take: -0.004, a: 0.95, land: 0.25, seed: 3 });
  ok(perfect.result.dist > up.result.dist + 15 && perfect.result.dist > dive.result.dist + 10, `body angle: in the band ${perfect.result.dist} m, upright ${up.result.dist} m, diving ${dive.result.dist} m`);
  ok(perfect.result.kind === 'telemark' && !perfect.result.fall, `press 0.25 s before touchdown = telemark (${perfect.result.kind})`);
  const two = jump({ take: -0.004, a: 0.66, seed: 3 });
  ok(two.result.kind === 'two' && two.result.style < perfect.result.style, `no landing press = two feet, style ${two.result.style} < ${perfect.result.style}`);
  ok(dive.result.fall, 'landing while diving (body angle > 0.93) = fall');
  const r = perfect.result;
  ok(r.judges.length === 5 && r.judges.every((j) => j >= 0 && j <= 20 && j * 2 === Math.round(j * 2)) && r.style <= 60, `five judges in halves 0..20, style ${r.style} (best/worst dropped)`);
  ok(Math.abs(r.distPts - Math.max(0, 60 + (r.dist - 110) * 1.8)) < 0.11 && Math.abs(r.total - r.distPts - r.style) < 0.11, `points: ${r.dist} m -> ${r.distPts} + style ${r.style} = ${r.total}`);
  ok(r.dist * 2 === Math.round(r.dist * 2), 'distance in half metres');
}
{
  // early mashing does not help: the first press in the 0.5 s window is the jump
  const s = new G.HoppSim({ seed: 5, startDelay: 0.2 });
  let t = 0, k = 0;
  while (s.phase === 'inrun' && t < 20) { if (++k % 6 === 0) { s.press(); s.release(); } s.update(DT); t += DT; }
  ok(s.takeoffErr != null && s.takeoffErr < -0.3, `mashing on the inrun jumps too early (error ${f2(s.takeoffErr)} s)`);
}
const hoppLv = [];
for (const L of [0, 1, 2]) {
  const d = [], pts = []; let falls = 0, nan = 0, tele = 0;
  for (let i = 0; i < N; i++) {
    const s = new G.HoppSim({ seed: 1000 + i, startDelay: 0.2 });
    const b = new G.HoppBot(s, L, 77 + i, 0);
    let t = 0;
    while (s.phase !== 'done' && t < 40) { b.update(DT); s.update(DT); t += DT; }
    const r = s.result;
    if (!r || !fin(r.dist) || !fin(r.total)) { nan++; continue; }
    d.push(r.dist); pts.push(r.total); if (r.fall) falls++; if (r.kind === 'telemark') tele++;
  }
  hoppLv.push(q(d, 0.5));
  console.log(`  ${G.LEVELS[L]}: dist p10/p50/p90 ${q(d, 0.1)}/${q(d, 0.5)}/${q(d, 0.9)} m, points p50 ${f1(q(pts, 0.5))}, falls ${falls}/${N}, telemark ${tele}/${N}`);
  ok(nan === 0 && Math.min(...d) > 30 && Math.max(...d) < 150, `${G.LEVELS[L]}: no NaN, all distances 30-150 m`);
  ok(falls / N < (L === 0 ? 0.12 : 0.06), `${G.LEVELS[L]}: falls ${(100 * falls / N).toFixed(1)} %`);
}
ok(hoppLv[0] < hoppLv[1] && hoppLv[1] < hoppLv[2], `levels ordered by median distance ${hoppLv.join(' < ')}`);
{
  const s = new G.HoppSim({ seed: 9, startDelay: 0.2 }); let t = 0;
  while (s.phase !== 'done' && t < 40) { s.update(DT); t += DT; }
  ok(s.phase === 'done' && s.result.dist < 80, `no input at all: the jump still ends (${s.result.dist} m, ${f1(t)} s)`);
}

// ================= SKØYTER =================
console.log('SKØYTER 500 M');
function race(l0, l1, seed, o) {
  o = o || {};
  const s = new G.SkateSim({ seed });
  const bots = [l0 == null ? null : new G.SkateBot(s, 0, l0, seed * 3 + 1, 0), l1 == null ? null : new G.SkateBot(s, 1, l1, seed * 7 + 2, 0)];
  if (o.perfect) for (const b of bots) if (b) { b.P = { rt: 0, sd: 0, lean: 0, rel: 0, wrong: 0 }; b.plan(); b.rt = 0.15; }
  let t = 0;
  while (s.phase !== 'over' && t < 200) { for (const b of bots) if (b) b.update(); if (o.each) o.each(s); s.update(DT); t += DT; }
  return s;
}
{
  const p = race(2, 2, 1, { perfect: true });
  ok(p.sk[0].time > 33 && p.sk[0].time < 37, `perfect rhythm: ${f2(p.sk[0].time)} s (100 m ${f2(p.sk[0].split)})`);
  // mashing: alternate feet every 0.08 s from the gun
  let last = -1, foot = 0;
  const m = race(null, 2, 2, { each: (s) => { if (s.phase === 'race' && s.t - last > 0.08) { last = s.t; s.press(0, foot); foot = 1 - foot; } } });
  ok(m.sk[0].time > p.sk[0].time + 3 && m.sk[0].time < 120, `button-mashing is slower than rhythm but finishes: ${f2(m.sk[0].time)} s, ${m.sk[0].slips} slips`);
  // same foot over and over does nothing much
  let lastS = -1;
  const sf = race(null, 2, 3, { each: (s) => { if (s.phase === 'race' && s.t - lastS > 0.4) { lastS = s.t; s.press(0, 0); } } });
  ok(sf.sk[0].time > 60 && sf.sk[0].time < 120, `one foot only: ${f1(sf.sk[0].time)} s (the auto shuffle carries the skater home)`);
  const lazy = race(null, null, 4);
  ok(lazy.sk.every((k) => k.time != null && k.time < 120 && !k.dnf), `no input: both still finish (${lazy.sk.map((k) => f1(k.time)).join(', ')} s)`);
}
{
  // false start: a press after KLAR restarts; after two the gun is waited for
  const s = new G.SkateSim({ seed: 5 });
  let t = 0, fs = 0;
  while (t < 3) { s.update(DT); t += DT; if (s.phase === 'set' && fs < 3) { s.press(0, 0); fs++; } }
  ok(s.sk[0].falseStarts === 2, `false starts counted and capped (${s.sk[0].falseStarts})`);
  // lean helps in the curve
  const a = race(2, 2, 6, { perfect: true });
  const noLean = race(null, 2, 6, { each: (s) => { const k = s.sk[0]; if (s.phase === 'race') { const T = G.skateT(k.v); if (G.SKATE_TRACK[G.skateSeg(k.s)].t !== 'c' && s.t - k.lastPush >= T && !(G.SKATE_TRACK[G.skateSeg(k.s) + 1] && G.SKATE_TRACK[G.skateSeg(k.s) + 1].t === 'c' && (G.SKATE_TRACK[G.skateSeg(k.s) + 1].s0 - k.s) / Math.max(1, k.v) < 0.5)) s.press(0, k.lastFoot === 0 ? 1 : 0); } } });
  ok(noLean.sk[0].time > a.sk[0].time + 1, `leaning through the curves matters: ${f2(a.sk[0].time)} s with, ${f2(noLean.sk[0].time)} s without`);
}
const skLv = [];
for (const L of [0, 1, 2]) {
  const ts = []; let nan = 0, dnf = 0;
  for (let i = 0; i < N; i++) { const s = race(L, L, 100 + i); for (const k of s.sk) { if (!fin(k.time)) nan++; else { ts.push(k.time); if (k.dnf) dnf++; } } }
  skLv.push(q(ts, 0.5));
  console.log(`  ${G.LEVELS[L]}: time p10/p50/p90 ${f2(q(ts, 0.1))}/${f2(q(ts, 0.5))}/${f2(q(ts, 0.9))} s`);
  ok(nan === 0 && dnf === 0 && q(ts, 0) > 33 && q(ts, 1) < 50, `${G.LEVELS[L]}: no NaN/DNF, times 33-50 s`);
}
ok(skLv[0] > skLv[1] && skLv[1] > skLv[2], `levels ordered ${skLv.map(f2).join(' > ')}`);

// ================= SKISKYTING =================
console.log('SKISKYTING');
const BI = G.BIATHLON;
{
  const s = new G.BiathlonSim({ seed: 1 });
  s.hr = 100; s.aim.m = 1; const lo = s.swayAmp(); s.hr = 170; const hi = s.swayAmp(); s.aim.m = 0.24; const held = s.swayAmp();
  ok(hi > lo * 1.6 && held < hi * 0.3, `sway grows with the pulse (${f2(lo)} at 100 bpm, ${f2(hi)} at 170) and settles when holding (${f2(held)})`);
}
function shootTest(mode, hr, n) {
  let hits = 0, shots = 0;
  for (let i = 0; i < n; i++) {
    const s = new G.BiathlonSim({ seed: 50 + i });
    s.phase = 'range'; s.rangeT0 = 0; s.hr = hr; s.aim.phase = 'down'; s.aim.pt = 0;
    let t = 0, holdAt = null;
    const r = G.RNG(i + 7);
    while (s.phase === 'range' && t < 60) {
      const A = s.aim;
      if (A.phase === 'aim') {
        if (mode === 'tap') { if (A.aimT > 0.3 + r() * 0.6) { s.setHeld(1); s.press(0); s.setHeld(0); } }
        else if (!A.holding) { if (holdAt == null) holdAt = s.t + 0.2; if (s.t >= holdAt) { s.setHeld(1); s.press(0); holdAt = null; } }
        else if (A.holdT > 0.6 && Math.hypot(A.x, A.y) < 0.45) s.setHeld(0);
      }
      s.hr = hr;
      s.step(DT); t += DT;
    }
    hits += s.shots.filter((x) => x).length; shots += s.shots.length;
  }
  return hits / Math.max(1, shots);
}
{
  const good = shootTest('hold', 100, 40), hot = shootTest('hold', 175, 40), tap = shootTest('tap', 100, 40);
  ok(good > 0.95, `hold and release on the centre at 100 bpm: ${(good * 100).toFixed(0)} % hits`);
  ok(tap < 0.55, `quick taps without holding: ${(tap * 100).toFixed(0)} % hits`);
  ok(hot >= 0.75, `careful shooting at 175 bpm still possible: ${(hot * 100).toFixed(0)} %`);
}
const biLv = [];
for (const L of [0, 1, 2]) {
  const ts = [], ms = []; let nan = 0, hrBad = 0;
  for (let i = 0; i < Math.ceil(N / 2); i++) {
    const r = G.simBiathlon(L, 1000 + i, 0);
    if (!fin(r.time) || r.dnf) { nan++; continue; }
    ts.push(r.time); ms.push(r.misses);
    if (!(r.hrIn >= 70 && r.hrIn <= 192)) hrBad++;
  }
  biLv.push(q(ts, 0.5));
  console.log(`  ${G.LEVELS[L]}: time p10/p50/p90 ${f1(q(ts, 0.1))}/${f1(q(ts, 0.5))}/${f1(q(ts, 0.9))} s, misses avg ${f2(mean(ms))}`);
  ok(nan === 0 && hrBad === 0 && q(ts, 0) > 45 && q(ts, 1) < 110, `${G.LEVELS[L]}: no NaN/DNF, pulse in range, times 45-110 s`);
}
ok(biLv[0] > biLv[1] && biLv[1] > biLv[2], `levels ordered ${biLv.map(f1).join(' > ')}`);
{
  const s = new G.BiathlonSim({ seed: 3 }); let n = 0;
  while (s.time == null && n < 120 * 400) { s.step(DT); n++; }
  ok(s.time != null && s.time < 200 && s.shots.length === 5, `no input: finishes anyway (${f1(s.time)} s, ${s.misses} misses, shots fired by themselves)`);
  const tr = s.trace, g = G.BiathlonSim.ghostAt(tr, 10), g2 = G.BiathlonSim.ghostAt(tr, 1e9);
  ok(g && fin(g.s) && g2.mode === 'fin', 'ghost lookup works (mid-race and after the finish)');
  let maxS = 0; for (const p of tr) { if (!(p[1] >= maxS - 1e-6 || p[2] !== 'ski')) maxS = -1; maxS = Math.max(maxS, p[1]); }
  ok(maxS >= BI.LEN - 1, 'the trace never runs backwards and reaches the finish');
}

// ================= SLALÅM =================
console.log('SLALÅM');
{
  let bad = 0;
  for (let i = 0; i < 300; i++) {
    const c = G.makeSlalomCourse(i + 1);
    for (let k = 0; k < c.gates.length; k++) {
      const g = c.gates[k];
      if (Math.abs(g.x) + G.SLALOM.GATE_W / 2 > G.SLALOM.FENCE - 2 || !fin(g.z)) bad++;
      if (k && (g.z - c.gates[k - 1].z < 14 || Math.abs(g.x - c.gates[k - 1].x) > 16)) bad++;
    }
    if (c.zEnd - c.gates[c.gates.length - 1].z < 20) bad++;
  }
  ok(bad === 0, '300 courses: gates inside the nets, 14+ m apart, finish after the last gate');
}
const slLv = [];
for (const L of [0, 1, 2]) {
  const ts = [], ms = []; let nan = 0;
  for (let i = 0; i < N; i++) { const r = G.simSlalom(G.makeSlalomCourse(100 + i), L, 7 + i, 0); if (!fin(r.time) || r.dnf) nan++; else { ts.push(r.time); ms.push(r.missed); } }
  slLv.push(q(ts, 0.5));
  console.log(`  ${G.LEVELS[L]}: time p10/p50/p90 ${f2(q(ts, 0.1))}/${f2(q(ts, 0.5))}/${f2(q(ts, 0.9))} s, missed gates avg ${f2(mean(ms))}`);
  ok(nan === 0 && q(ts, 0) > 30 && q(ts, 1) < 75, `${G.LEVELS[L]}: no NaN/DNF, times 30-75 s`);
}
ok(slLv[0] > slLv[1] && slLv[1] > slLv[2], `levels ordered ${slLv.map(f2).join(' > ')}`);
{
  const c = G.makeSlalomCourse(5);
  const run = (fn) => { const s = new G.SlalomSim({ course: c }); let n = 0; while (s.time == null && n < 120 * 200) { fn(s); s.step(DT); n++; } return s; };
  const none = run(() => {}), right = run((s) => s.setInput(false, true)), both = run((s) => s.setInput(true, true));
  ok(none.time != null && none.missed > 5, `no input: straight down, finishes (${f1(none.time)} s incl. ${none.missed} missed gates)`);
  ok(right.time != null && right.raw < 150, `holding right the whole way: still finishes (${f1(right.raw)} s, ${right.fences} nets)`);
  ok(both.time != null && both.raw < 150, `snowploughing the whole way: finishes (${f1(both.raw)} s)`);
  ok(G.SlalomSim.ghostAt(none.trace, 5) && fin(G.SlalomSim.ghostAt(none.trace, 5).z), 'ghost lookup works');
}
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
