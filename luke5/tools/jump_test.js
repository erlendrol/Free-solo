'use strict';
// Node tests for the jump physics: hill geometry, determinism, no NaN, take-off/flight/landing sensitivities,
// score ranges, the skill gradient (random < novice < good < expert, clearly spread) on every hill, the control-scheme
// comparison (glide vs pulse) and a compensation calibration report (gate and wind points vs. distance).
// usage: node luke5/tools/jump_test.js [n=150]
const load = require('./load.js');
const G = load();
const N = +(process.argv[2] || 150);
let fails = 0, oks = 0;
const ok = (c, msg) => { if (c) { oks++; console.log('  ok   ' + msg); } else { fails++; console.log('  FAIL ' + msg); } };
const q = (a, p) => { a = a.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * p))]; };
const finite = (v) => typeof v === 'number' && isFinite(v);

console.log('hills');
for (const id of ['normal', 'stor', 'fly']) {
  const H = G.HILLS[id];
  const k = H.atDist(H.K), hs = H.atDist(H.HS);
  const hn = -k.y / k.x;
  let mono = true, smooth = true, nan = false;
  for (let i = 1; i < H.gm; i++) {
    if (!finite(H.gy[i]) || !finite(H.gb[i])) nan = true;
    if (H.gy[i] > H.gy[i - 1] + 1e-9 && H.gl[i] < H.L.lFlat) mono = false;
    if (Math.abs(H.gb[i] - H.gb[i - 1]) > 0.02) smooth = false;
  }
  ok(!nan, `${id}: profile finite`);
  ok(mono, `${id}: landing hill descends monotonically to the outrun`);
  ok(smooth, `${id}: slope angle continuous (no kinks > 1.1 deg per 0.25 m)`);
  ok(hn > 0.5 && hn < 0.66, `${id}: h/n at K = ${hn.toFixed(3)} (0.5..0.66)`);
  ok(k.b * 57.3 > 30 && k.b * 57.3 < 38 && hs.b * 57.3 > 28, `${id}: slope at K ${(k.b * 57.3).toFixed(1)} deg, at HS ${(hs.b * 57.3).toFixed(1)} deg`);
  ok(Math.abs(H.dist(H.kX) - H.K) < 0.05 && Math.abs(H.dist(H.hsX) - H.HS) < 0.05, `${id}: K and HS at their arc lengths`);
  // inrun speeds increase with the gate
  let prev = 0, inc = true;
  const sp = [];
  for (const g of [1, H.refGate, H.gates]) {
    const J = new G.Jump({ hill: H, gate: g, cond: { wind: 0, gust: 0 }, greenAt: 0 });
    J.go(); while (J.phase === 'inrun') J.step(G.Jump.STEP);
    sp.push((J.edgeV * 3.6).toFixed(1)); if (J.edgeV <= prev) inc = false; prev = J.edgeV;
  }
  ok(inc, `${id}: inrun speed rises with the gate (${sp.join(' / ')} km/h at gates 1 / ${H.refGate} / ${H.gates})`);
}
{
  const v = (id) => { const J = new G.Jump({ hill: G.HILLS[id], cond: { wind: 0, gust: 0 }, greenAt: 0 }); J.go(); while (J.phase === 'inrun') J.step(G.Jump.STEP); return J.edgeV * 3.6; };
  ok(v('normal') > 80 && v('normal') < 90 && v('stor') > 88 && v('stor') < 97 && v('fly') > 97 && v('fly') < 106, `reference speeds normal ${v('normal').toFixed(1)}, large ${v('stor').toFixed(1)}, flying ${v('fly').toFixed(1)} km/h`);
}

console.log('determinism and sanity');
{
  const a = G.botJump({ hill: G.HILLS.fly, seed: 42, skill: 'good', cond: { wind: 0.4, gust: 0.6 } });
  const b = G.botJump({ hill: G.HILLS.fly, seed: 42, skill: 'good', cond: { wind: 0.4, gust: 0.6 } });
  ok(JSON.stringify(a.result) === JSON.stringify(b.result) && a.rec.length === b.rec.length && JSON.stringify(a.rec[a.rec.length - 1]) === JSON.stringify(b.rec[b.rec.length - 1]), 'same seed + same inputs = identical jump and replay');
  const c = G.botJump({ hill: G.HILLS.fly, seed: 43, skill: 'good', cond: { wind: 0.4, gust: 0.6 } });
  ok(JSON.stringify(a.result) !== JSON.stringify(c.result), 'another seed = another jump');
  // frame-rate independence: the same inputs through update() at 30/60/144 fps give the same jump
  const res = [30, 60, 144].map((fps) => {
    const J = new G.Jump({ hill: G.HILLS.stor, seed: 5, cond: { wind: 0, gust: 0.3 }, greenAt: 0 });
    let t = 0; const dt = 1 / fps;
    J.go();
    let rel = false, re = false, land = false;
    while (J.phase !== 'done' && t < 60) {
      J.update(dt); t += dt;
      if (!rel && J.phase === 'inrun' && J.timeToEdge() < 0.05) { J.jump(); rel = true; }
      if (!re && J.phase === 'air' && J.airT > 0.2) { J.engage(true); J.lean(0.3); re = true; }
      if (!land && J.phase === 'air' && J.timeToTouch() < 0.4) { J.land(); land = true; }
    }
    return J.result.dist;
  });
  ok(Math.max(...res) - Math.min(...res) <= 3, `frame rate barely matters (fixed 120 Hz steps): ${res.join(' / ')} m at 30/60/144 fps`);
}
{
  let nan = 0, bad = 0, styleBad = 0, n = 0;
  for (const id of ['normal', 'stor', 'fly']) for (const sk of ['random', 'novice', 'good', 'expert']) for (let i = 0; i < 25; i++) {
    const J = G.botJump({ hill: G.HILLS[id], seed: 700 + i, skill: sk, scheme: i % 3 ? 'glide' : 'pulse', cond: { wind: (i % 5 - 2) * 0.6, gust: (i % 4) * 0.3, temp: -20 + i } });
    n++;
    const r = J.result;
    if (!r || ![r.dist, r.total, r.style, r.distPts, r.windComp, r.gateComp].every(finite)) nan++;
    for (const f of J.rec) if (!f.every((v) => finite(v))) { nan++; break; }
    if (!r || r.dist < 0 || r.dist > G.HILLS[id].HS * 1.3 || r.total < 0) bad++;
    if (!r || r.marks.some((m) => m < 0 || m > 20 || (m * 2) % 1 !== 0) || r.style > 60) styleBad++;
  }
  ok(nan === 0, `no NaN in ${n} jumps (results and every replay frame)`);
  ok(bad === 0, `distances 0..1.3 HS and points >= 0 in ${n} jumps`);
  ok(styleBad === 0, 'judges: marks 0..20 in half points, style <= 60');
}

console.log('take-off, flight and landing');
function scripted(id, o) {
  const H = G.HILLS[id];
  const J = new G.Jump({ hill: H, gate: o.gate || H.refGate, seed: 1, cond: { wind: o.wind || 0, gust: 0 }, greenAt: 0 });
  J.go();
  let jumped = false;
  while (J.phase !== 'done') {
    const e = G.JP.T_OPT + (o.err || 0);
    if (!jumped && !o.nopop) {
      if (J.phase === 'inrun' && e <= 0 && J.timeToEdge() <= -e) { J.jump(); jumped = true; }
      else if (J.phase === 'air' && e > 0 && J.t - J.edgeT >= e) { J.jump(); jumped = true; }
    }
    if (J.phase === 'air') {
      if (!J.engaged && J.airT >= (o.engage || 0.16)) J.engage(true);
      const a = o.plan ? G.planAt(o.plan, J.x / H.K) : (o.a || 28);
      J.lean((G.JP.NEUTRAL - a) / G.JP.LEAN_RANGE);
      if (J.landT == null && J.timeToTouch() < (o.prep || 0.42)) J.land();
    }
    J.step(G.Jump.STEP);
  }
  return J;
}
for (const id of ['stor', 'fly']) {
  const d = (o) => scripted(id, o).result.dist;
  const P = d({ err: 0 }), E5 = d({ err: -0.05 }), E10 = d({ err: -0.1 }), L5 = d({ err: 0.05 }), L10 = d({ err: 0.1 });
  ok(P >= E5 && E5 > E10 && P >= L5 && L5 > L10, `${id}: take-off timing graded: perfect ${P}, early 50/100 ms ${E5}/${E10}, late 50/100 ms ${L5}/${L10}`);
  ok(P - E10 > 8 && P - L10 > 8, `${id}: a 100 ms miss costs real metres (${(P - E10).toFixed(1)} / ${(P - L10).toFixed(1)})`);
  const NP = scripted(id, { nopop: true, engage: 0.4 });
  ok(NP.result.dist < P * 0.5, `${id}: no pop at all = a short jump (${NP.result.dist} m)`);
  const T15 = d({ engage: 0.15 }), T40 = d({ engage: 0.4 }), T80 = d({ engage: 0.8 });
  ok(T15 > T40 && T40 > T80, `${id}: quicker into the V = further: re-touch 0.15/0.4/0.8 s = ${T15}/${T40}/${T80}`);
  const a22 = d({ a: 22 }), a28 = d({ a: 28 }), a35 = d({ a: 35 }), a42 = d({ a: 42 }), plan = d({ plan: G.PLAN_EXPERT });
  ok(a28 > a22 && a28 > a35 && a35 > a42, `${id}: constant attack angle 22/28/35/42 = ${a22}/${a28}/${a35}/${a42} (best in the middle)`);
  ok(plan > a28 + 3, `${id}: the attack-float-land schedule beats the best constant angle: ${plan} vs ${a28}`);
  const w = [-1.5, 0, 1.5].map((x) => d({ wind: x }));
  ok(w[0] < w[1] && w[1] < w[2], `${id}: head wind helps, tail wind hurts: ${w.join(' / ')} m at -1.5/0/+1.5 m/s`);
  const pe = scripted(id, { prep: 0.2 }), pg = scripted(id, { prep: 0.45 }), pl = scripted(id, { prep: 1.4 });
  ok(pg.landing.type === 'telemark' && pe.landing.type !== 'telemark', `${id}: landing prep 0.45 s = telemark, 0.2 s = ${pe.landing.type}`);
  ok(pl.result.dist < pg.result.dist, `${id}: preparing the landing far too early costs distance (${pl.result.dist} vs ${pg.result.dist})`);
}
{
  // dive: hold full lean in strong gusts long enough and the tips go down
  let dives = 0;
  for (let i = 0; i < 40; i++) {
    const J = new G.Jump({ hill: G.HILLS.fly, seed: 300 + i, cond: { wind: 0, gust: 1.2 }, greenAt: 0 });
    J.go();
    while (J.phase !== 'done') {
      if (J.phase === 'inrun' && J.jumpT == null && J.timeToEdge() < 0.03) J.jump();
      if (J.phase === 'air') { J.engage(true); J.lean(1); }
      J.step(G.Jump.STEP);
    }
    if (J.fallWhy === 'dive') dives++;
  }
  ok(dives >= 4 && dives <= 36, `full forward lean in strong gusts sometimes ends in a dive (${dives}/40): risk, not certain death`);
}

console.log(`skill gradient (glide = the easy scheme, ${N} jumps per level, wind 0.2 m/s, gusts 0.45)`);
const grad = {};
for (const id of ['normal', 'stor', 'fly']) {
  const H = G.HILLS[id];
  grad[id] = {};
  for (const sk of ['random', 'novice', 'good', 'expert']) {
    const d = [], pts = []; let falls = 0, tele = 0;
    for (let i = 0; i < N; i++) {
      const J = G.botJump({ hill: H, seed: 5000 + i, skill: sk, cond: { wind: 0.2, gust: 0.45 } });
      d.push(J.result.dist); pts.push(J.result.total); if (J.result.fall) falls++; if (J.result.landing === 'telemark') tele++;
    }
    grad[id][sk] = { p10: q(d, 0.1), p50: q(d, 0.5), p90: q(d, 0.9), pts: q(pts, 0.5), falls: falls / N, tele: tele / N };
  }
  const g = grad[id];
  console.log(`  ${id.padEnd(6)} ` + ['random', 'novice', 'good', 'expert'].map((k) => `${k} ${g[k].p10}/${g[k].p50}/${g[k].p90} m (${g[k].pts.toFixed(0)} p, fall ${(g[k].falls * 100).toFixed(0)}%, tele ${(g[k].tele * 100).toFixed(0)}%)`).join(' | '));
  ok(g.random.p50 < g.novice.p10 && g.novice.p50 < g.good.p50 && g.good.p50 < g.expert.p50, `${id}: medians ordered random < novice < good < expert`);
  ok(g.good.p50 - g.novice.p50 >= H.K * 0.06 && g.expert.p50 - g.good.p50 >= H.K * 0.05, `${id}: levels clearly apart (novice->good ${(g.good.p50 - g.novice.p50).toFixed(1)} m, good->expert ${(g.expert.p50 - g.good.p50).toFixed(1)} m)`);
  ok(g.expert.p50 >= H.HS * 0.95 && g.novice.p50 < H.K, `${id}: experts reach HS territory (${g.expert.p50}), novices stay short of K (${g.novice.p50})`);
  ok(g.good.falls < 0.05 && g.novice.falls < 0.1, `${id}: falls are rare for real players (novice ${(g.novice.falls * 100).toFixed(0)}%, good ${(g.good.falls * 100).toFixed(0)}%)`);
}
{
  const F = grad.fly;
  ok(F.expert.p90 >= 240, `flying hill: 240+ m is reachable for the best (expert p90 ${F.expert.p90} m) ...`);
  ok(F.good.p50 < 235, `... but a real achievement (good players' median ${F.good.p50} m)`);
}

console.log('control schemes (same human models; balance = the default, DSJ-like)');
for (const id of ['stor', 'fly']) {
  const rows = {};
  for (const scheme of ['balance', 'glide', 'pulse']) {
    rows[scheme] = {};
    for (const sk of ['novice', 'good', 'expert']) {
      const d = []; let presses = 0, falls = 0, rot = 0;
      const M = Math.min(N, 100);
      for (let i = 0; i < M; i++) {
        const J = G.botJump({ hill: G.HILLS[id], seed: 9000 + i, skill: sk, scheme, cond: { wind: 0.2, gust: 0.45 } });
        d.push(J.result.dist); presses += J.ctl.pressN; if (J.result.fall) falls++; rot += J.nudges || 0;
      }
      rows[scheme][sk] = { p50: q(d, 0.5), p90: q(d, 0.9), presses: presses / M, falls: falls / M, rot: rot / M };
    }
    const r = rows[scheme];
    console.log(`  ${id} ${scheme.padEnd(7)} novice ${r.novice.p50} / good ${r.good.p50} / expert ${r.expert.p50} m (expert p90 ${r.expert.p90}); touches ${r.novice.presses.toFixed(1)} / ${r.good.presses.toFixed(1)} / ${r.expert.presses.toFixed(1)}; falls ${(r.novice.falls * 100).toFixed(0)}/${(r.good.falls * 100).toFixed(0)}/${(r.expert.falls * 100).toFixed(0)}%` + (scheme === 'balance' ? `; body rotated ${r.novice.rot.toFixed(0)}/${r.good.rot.toFixed(0)}/${r.expert.rot.toFixed(0)} deg per jump` : ''));
  }
  const B = rows.balance, Gl = rows.glide, Pu = rows.pulse;
  ok(B.expert.p50 >= Gl.expert.p50 - H_TOL(id) && B.expert.p50 > Pu.expert.p50, `${id}: balance reaches the same ceiling as glide (${B.expert.p50} vs ${Gl.expert.p50}) and beats pulse (${Pu.expert.p50})`);
  ok(B.expert.p50 - B.novice.p50 > Gl.expert.p50 - Gl.novice.p50, `${id}: balance has the widest skill spread (${(B.expert.p50 - B.novice.p50).toFixed(1)} m vs glide ${(Gl.expert.p50 - Gl.novice.p50).toFixed(1)} m)`);
  ok(B.novice.falls < 0.3 && B.good.falls < 0.08 && B.expert.falls < 0.06, `${id}: balance is hard but fair: falls novice ${(B.novice.falls * 100).toFixed(0)}%, good ${(B.good.falls * 100).toFixed(0)}%, expert ${(B.expert.falls * 100).toFixed(0)}%`);
  ok(Gl.expert.p50 > Pu.expert.p50 && Gl.good.presses < Pu.good.presses / 3, `${id}: glide beats pulse with far fewer touches (${Gl.good.presses.toFixed(1)} vs ${Pu.good.presses.toFixed(1)})`);
}
function H_TOL(id) { return id === 'fly' ? 6 : 4; }
{
  // landing choice: far beyond HS a telemark is a gamble, two-footed is the safe call
  const H = G.HILLS.fly;
  const out = { tele: { fall: 0, hand: 0, n: 0 }, two: { fall: 0, hand: 0, n: 0 } };
  for (const kind of ['tele', 'two']) for (let i = 0; i < 40; i++) {
    const J = new G.Jump({ hill: H, gate: H.refGate + 1, seed: 400 + i, cond: { wind: 0.25, gust: 0.3 }, greenAt: 0 });
    J.go();
    while (J.phase !== 'done') {
      if (J.phase === 'inrun' && J.jumpT == null && J.timeToEdge() < 0.03) J.jump();
      if (J.phase === 'air') { if (!J.engaged && J.airT > 0.15) J.engage(true); J.lean((G.JP.NEUTRAL - G.planAt(G.PLAN_EXPERT, J.x / H.K)) / G.JP.LEAN_RANGE); if (J.landT == null && J.timeToTouch() < 0.45) J.land(kind); }
      J.step(G.Jump.STEP);
    }
    if (J.result.dist > H.HS) { out[kind].n++; if (J.result.fall) out[kind].fall++; if (J.result.landing === 'hand') out[kind].hand++; }
  }
  const bad = (o) => (o.fall + o.hand) / Math.max(1, o.n);
  ok(out.tele.n > 10 && bad(out.tele) > bad(out.two) + 0.15, `beyond HS a telemark goes wrong more often (${(bad(out.tele) * 100).toFixed(0)}% hand/fall in ${out.tele.n}) than two feet (${(bad(out.two) * 100).toFixed(0)}% in ${out.two.n})`);
}

console.log('compensation calibration (good bots, 60 jumps per setting): metres per gate and per m/s, as points');
for (const id of ['normal', 'stor', 'fly']) {
  const H = G.HILLS[id];
  const med = (o) => { const d = []; for (let i = 0; i < 60; i++) d.push(G.botJump(Object.assign({ hill: H, seed: 12000 + i, skill: 'good' }, o)).result.dist); return q(d, 0.5); };
  const g0 = med({ gate: H.refGate - 3, cond: { wind: 0, gust: 0.3 } }), g1 = med({ gate: H.refGate + 3, cond: { wind: 0, gust: 0.3 } });
  const w0 = med({ cond: { wind: -1, gust: 0.3 } }), w1 = med({ cond: { wind: 1, gust: 0.3 } }), wz = med({ cond: { wind: 0, gust: 0.3 } });
  const perGate = (g1 - g0) / 6, head = w1 - wz, tail = wz - w0;
  console.log(`  ${id}: ${perGate.toFixed(2)} m/gate -> ${(perGate * H.meter).toFixed(1)} p (set ${H.def.gatePts}); head ${head.toFixed(1)} m/(m/s) -> ${(head * H.meter).toFixed(1)} p (set ${H.def.windHead}); tail ${tail.toFixed(1)} -> ${(tail * H.meter).toFixed(1)} p (set ${H.def.windTail})`);
  ok(Math.abs(perGate * H.meter - H.def.gatePts) < H.def.gatePts * 0.45, `${id}: gate points roughly fair`);
  ok(Math.abs(head * H.meter - H.def.windHead) < H.def.windHead * 0.5, `${id}: head-wind points roughly fair`);
}

// ---------- the skis: today's length, and in the air an open V whose tails never cross ----------
// (the jumper model, posed through the whole flight: take-off, the V opening, leaning forward and back, the landing
// preparation; tails and tips measured in the body frame, centre to centre, the skis are 11-12 cm wide)
{
  const GJ = require('./load.js')(['m4.js', 'figure.js', 'jumper.js']);
  const M = new GJ.Jumper({});
  // the figure standing: the top of the helmet about 0.12 m over the head joint, the boot sole 0.06 m over the ski
  const tall = M.solve(GJ.JPOSES.stand).head[1] + 0.12 - 0.06, S = GJ.JSEG, toe = (S.ski - S.skiFront + 0.22) / S.ski;
  ok(S.ski / tall > 1.38 && S.ski / tall <= 1.46, `skis ${S.ski} m, ${(S.ski / tall * 100).toFixed(0)} % of the jumper's ${tall.toFixed(2)} m (the rules allow at most 145 %)`);
  ok(toe > 0.4 && toe <= 0.44, `binding where the rules put it: tip to boot toe ${(100 - toe * 100).toFixed(0)} % of the ski (at most 57 %)`);
  let minTail = 9, minAirTail = 9, vOk = true, n = 0;
  for (const airT of [0, 0.05, 0.1, 0.2, 0.4, 1, 3]) for (const tr of [0, 0.25, 0.5, 0.75, 1]) for (const prep of [0, 0.3, 0.6, 1]) for (const cmd of [10, 22, 30, 40, 48, 60]) {
    const f = [0, 2, 0, 0, 0, tr, prep, 0, 90, cmd, 0, 0, 0, 0];
    M.solve(GJ.poseFor(f, { airT }));
    M.place([0, 0, 0], 0); const W = M.worldJoints();
    const tail = W.rtail[2] - W.ltail[2], tip = W.rtip[2] - W.ltip[2];
    minTail = Math.min(minTail, tail); n++;
    if (tr >= 0.75 && prep === 0) { minAirTail = Math.min(minAirTail, tail); if (tip < tail + 0.5) vOk = false; }
  }
  ok(minTail > 0.13, `skis never cross in the air: tails at least ${(minTail * 100).toFixed(0)} cm apart centre to centre (${n} poses)`);
  const fly = GJ.JPOSES.fly;
  ok(fly.vee * 2 >= 28 && fly.vee * 2 <= 40, `the V in full flight ${fly.vee * 2} degrees, as wide as today's jumpers fly it (about 30-40)`);
  ok(vOk && minAirTail > 0.22 && minAirTail < 0.4, `in full flight an open V: tails ${(minAirTail * 100).toFixed(0)} cm apart, tips far wider`);
}

console.log(`\n${fails ? 'FAILED ' + fails : 'ALL OK'} (${oks} checks)`);
process.exit(fails ? 1 : 0);
