'use strict';
// Rider physics: landing judgement, flips, grinds, piles, chimneys, gaps, rocks, avalanche, continue —
// then bots riding many seeded courses.
// usage: node luke3/tools/physics_test.js [runs=60] [seconds=240]
const G = require('./load.js')();
const P = G.PHYS;
const RUNS = +(process.argv[2] || 60), SECS = +(process.argv[3] || 240);
const fails = [];
const check = (ok, msg) => { if (!ok) { fails.push(msg); console.log('  FAIL', msg); } };
const TAU = Math.PI * 2;

// ---------- unit checks ----------
function airborneAt(w, x, h, ang, rot) {
  const r = w.r, T = w.t;
  T.ensure(x + 100);
  r.x = x; r.y = T.h(x) - h; r.vx = 12; r.vy = 12 * T.slope(x) + 3; r.mode = 'air'; r.airT = 0.8; r.rot = rot || 0; r.spin = 0; r.jumped = true;
  r.ang = Math.atan(T.slope(x)) + ang;
}
function runUntil(w, pred, secs) { for (let i = 0; i < (secs || 3) * 240 && !pred(); i++) w.step(1 / 240); }
function firstPlainX(w, from) { for (let x = from; x < from + 400; x += 1) if (w.isSafeX(x) && w.isSafeX(x + 8)) return x; return from; }

{
  // landing quality by angle (no input, auto-level off by holding briefly? -> set spin 0 and hold false; auto-level only nudges)
  for (const [ang, want] of [[0.05, 'perfect'], [0.45, 'good'], [0.85, 'sketchy'], [1.4, 'crash']]) {
    const w = new G.World(11, { noAvalanche: true });
    const x = firstPlainX(w, 60);
    airborneAt(w, x, 0.02, ang);
    w.r.airT = 0.8;
    for (let i = 0; i < 6; i++) w.step(1 / 240);
    const ev = w.events.find((e) => e.type === 'land' || e.type === 'crash');
    const got = ev ? (ev.type === 'crash' ? 'crash' : ev.q) : 'none';
    check(got === want, `landing at ${ang} rad -> ${got} (want ${want})`);
  }
  // flips are counted from the accumulated rotation
  check(G.flipsOf(TAU - 0.5) === 1 && G.flipsOf(TAU - 1.0) === 0 && G.flipsOf(2 * TAU - 0.3) === 2 && G.flipsOf(3 * TAU + 0.5) === 3, 'flip counting');
  // a real backflip: jump from a kicker lip, hold, release, land
  {
    const w = new G.World(5, { noAvalanche: true });
    const bot = new G.Bot(w, { flips: true, maxFlips: 1 });
    let flips = 0, t = 0;
    while (t < 60 && !w.over && flips === 0) { bot.update(1 / 60); w.update(1 / 60); t += 1 / 60; for (const e of w.events) if (e.type === 'land' && e.flips) flips = e.flips; w.events.length = 0; }
    check(flips === 1, `bot backflip lands (${flips})`);
  }
  // jump only from the ground (and just after leaving it)
  {
    const w = new G.World(3, { noAvalanche: true });
    const x = firstPlainX(w, 40);
    w.r.x = x; w.r.y = w.t.h(x); w.r.mode = 'ground';
    w.press(); w.release();
    check(w.r.mode === 'air' && w.r.jumped && w.r.vy < -P.jump * 0.5, 'tap jumps from the ground');
    const vy = w.r.vy;
    w.step(1 / 240); w.r.airT = 0.5; w.r.coyote = 0.5;
    w.press(); w.release();
    check(w.r.vy > vy - 0.5, 'no second jump in the air');
    // hold in the air rotates, release stops
    w.press();
    for (let i = 0; i < 60; i++) w.step(1 / 240);
    const rot1 = w.r.rot;
    w.release();
    for (let i = 0; i < 60; i++) w.step(1 / 240);
    const rot2 = w.r.rot;
    for (let i = 0; i < 30; i++) w.step(1 / 240);
    check(rot1 > 0.6 && rot2 - rot1 < 0.6 && Math.abs(w.r.rot - rot2) < 1e-9 || w.r.mode !== 'air', `hold rotates, release stops (${rot1.toFixed(2)} ${rot2.toFixed(2)} ${w.r.rot.toFixed(2)})`);
  }
  // gaps: no input at the minimum speed clears every gap of a long course
  {
    let gaps = 0, ok = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const w = new G.World(seed, { noAvalanche: true });
      w.t.ensure(5000);
      for (const g of w.t.gaps) {
        if (g.x0 > 4800) continue;
        gaps++;
        const T = w.t, i = T.pieces.findIndex((p) => p.kind === 'gap' && p.x0 === g.x0), q = T.pieces[i - 1];
        const ww = new G.World(seed, { noAvalanche: true });
        ww.t.ensure(g.x0 + 200);
        const x = q.x0 + 0.5;
        ww.r.x = x; ww.r.y = ww.t.h(x); ww.r.s = P.vmin; ww.r.mode = 'ground'; ww.r.ang = Math.atan(ww.t.slope(x));
        runUntil(ww, () => ww.r.x > g.x1 + 3 && ww.r.mode === 'ground' || ww.r.mode === 'crash', 6);
        if (ww.r.mode !== 'crash') ok++; else check(false, `seed ${seed} gap at ${g.x0.toFixed(1)}: ${ww.crash.cause}`);
      }
    }
    check(ok === gaps, `min-speed passive rider clears gaps ${ok}/${gaps}`);
    console.log(`  gaps cleared at minimum speed without input: ${ok}/${gaps}`);
  }
  // rocks: riding into one crashes; jumping it scores a hop
  {
    const w = new G.World(21, { noAvalanche: true });
    w.t.ensure(3000);
    const k = w.t.rocks.find((k) => k.x0 > 300);
    const ww = new G.World(21, { noAvalanche: true });
    ww.t.ensure(k.x0 + 100);
    ww.r.x = k.x0 - 12; ww.r.y = ww.t.h(ww.r.x); ww.r.s = 12; ww.r.mode = 'ground';
    runUntil(ww, () => ww.r.mode === 'crash' || ww.r.x > k.x1 + 2, 4);
    check(ww.r.mode === 'crash' && /rock|log/.test(ww.crash.cause), 'riding into a rock crashes');
    const w2 = new G.World(21, { noAvalanche: true });
    w2.t.ensure(k.x0 + 100);
    w2.r.x = k.x0 - 12; w2.r.y = w2.t.h(w2.r.x); w2.r.s = 12; w2.r.mode = 'ground';
    runUntil(w2, () => w2.r.x > k.x0 - 12 * 0.3 - 0.6, 3);
    w2.press(); w2.release();
    runUntil(w2, () => w2.r.mode === 'crash' || (w2.r.x > k.x1 + 2 && w2.r.mode === 'ground'), 4);
    check(w2.r.mode !== 'crash' && w2.stats.rocks === 1, `jumping a rock: ${w2.r.mode} hops ${w2.stats.rocks}`);
  }
  // fences: riding onto one from the snow grinds it; leaving it scores
  {
    let tried = 0, ground = 0;
    for (let seed = 1; seed <= 20 && tried < 5; seed++) {
      const w = new G.World(seed, { noAvalanche: true });
      w.t.ensure(4000);
      const rail = w.t.rails.find((r) => r.kind === 'fence' && r.x0 > 100);
      if (!rail) continue;
      tried++;
      const ww = new G.World(seed, { noAvalanche: true });
      ww.t.ensure(rail.x0 + 100);
      ww.r.x = rail.x0 - 6; ww.r.y = ww.t.h(ww.r.x); ww.r.s = 11; ww.r.mode = 'ground';
      let grinded = 0;
      runUntil(ww, () => { for (const e of ww.events) if (e.type === 'grindEnd') grinded = e.len; ww.events.length = 0; return grinded > 0 || ww.r.mode === 'crash'; }, 6);
      if (grinded > 5) ground++;
    }
    check(tried > 0 && ground === tried, `fence mounted from the snow and ground ${ground}/${tried}`);
  }
  // snow piles bounce; chimneys take presents
  {
    const w = new G.World(4, { noAvalanche: true });
    const bot = new G.Bot(w, { flips: false });
    let bounces = 0, delivered = 0, empty = 0;
    for (let t = 0; t < 120 && !w.over; t += 1 / 60) {
      bot.update(1 / 60); w.update(1 / 60);
      for (const e of w.events) { if (e.type === 'bounce') bounces++; if (e.type === 'deliver') delivered++; if (e.type === 'chimneyEmpty') empty++; }
      w.events.length = 0;
    }
    check(bounces > 0 && delivered > 0, `piles bounce (${bounces}) and chimneys take presents (${delivered}, ${empty} passed empty-handed)`);
    check(w.carry >= 0 && w.stats.presents >= w.stats.delivered, 'present accounting');
  }
  // avalanche: a rider stuck at minimum speed is caught, one who keeps flowing is not
  {
    const w = new G.World(8);
    w.nextAvX = 100;
    let t = 0;
    while (!w.over && t < 60) { w.update(1 / 60); t += 1 / 60; if (w.r.mode === 'ground') w.r.s = P.vmin; }
    check(w.crash && w.crash.cause === 'avalanche', 'slow rider caught by the snow slide');
  }
  // continue: snapshot -> new world -> same course, safe spot, same score
  {
    const w = new G.World(77);
    const bot = new G.Bot(w, { flips: true });
    for (let t = 0; t < 70 && !w.over; t += 1 / 60) { bot.update(1 / 60); w.update(1 / 60); w.events.length = 0; }
    const snap = JSON.parse(JSON.stringify(w.snapshot()));
    const w2 = new G.World(snap.seed);
    w2.restoreAt(snap);
    const same = Math.abs(w2.t.h(snap.x) - w.t.h(snap.x)) < 1e-9;
    check(same && w2.score === w.score && w2.r.mode === 'ground' && w2.isSafeX(w2.r.x) && Math.abs(w2.r.x - snap.x) < 60, `continue at a safe spot (x ${snap.x.toFixed(1)} -> ${w2.r.x.toFixed(1)}, score ${w2.score}/${w.score})`);
    const bot2 = new G.Bot(w2, { flips: false });
    for (let t = 0; t < 10 && !w2.over; t += 1 / 60) { bot2.update(1 / 60); w2.update(1 / 60); }
    check(!w2.over, 'continued run rides on');
  }
}

// ---------- bots on many courses ----------
const BOTS = [
  ['passive (only jumps rocks)', { flips: false, skill: 1 }],
  ['tricks (flips up to double)', { flips: true, maxFlips: 2, skill: 1 }],
  ['sloppy (badly timed rock jumps)', { flips: false, skill: 0.2 }],
  ['newbie (random taps, some long holds)', { newbie: true }],
  ['monkey (random taps and holds)', { monkey: true }],
];
for (const [name, opts] of BOTS) {
  const res = [];
  const t0 = Date.now();
  for (let i = 0; i < RUNS; i++) {
    const seed = (i * 2654435761 + 12345) >>> 0;
    const w = new G.World(seed);
    const bot = new G.Bot(w, opts);
    let t = 0, nan = false;
    const q = { perfect: 0, good: 0, sketchy: 0 };
    while (!w.over && t < SECS) {
      bot.update(1 / 60); w.update(1 / 60); t += 1 / 60;
      for (const e of w.events) if (e.type === 'land') q[e.q]++;
      w.events.length = 0;
      if (!isFinite(w.r.x) || !isFinite(w.r.y) || !isFinite(w.r.vx)) { nan = true; break; }
    }
    res.push({ dist: w.r.x, t, cause: w.crash ? w.crash.cause : null, nan, st: w.stats, q, v: w.r.x / t });
  }
  const causes = {};
  for (const r of res) causes[r.cause || (r.nan ? 'NaN' : 'alive')] = (causes[r.cause || (r.nan ? 'NaN' : 'alive')] || 0) + 1;
  const avg = (f) => res.reduce((a, r) => a + f(r), 0) / res.length;
  const sorted = res.map((r) => r.dist).sort((a, b) => a - b);
  console.log(`${name}: ${RUNS} runs x ${SECS} s (${((Date.now() - t0) / 1000).toFixed(1)} s cpu) | dist avg ${avg((r) => r.dist).toFixed(0)} m, p10 ${sorted[Math.floor(RUNS * 0.1)].toFixed(0)} m | speed ${avg((r) => r.v).toFixed(1)} m/s | ` +
    `flips ${avg((r) => r.st.flips).toFixed(1)}, grind ${avg((r) => r.st.grind).toFixed(0)} m, delivered ${avg((r) => r.st.delivered).toFixed(1)}, stars ${avg((r) => r.st.stars).toFixed(0)}, bounces ${avg((r) => r.st.bounces).toFixed(1)}, rocks ${avg((r) => r.st.rocks).toFixed(1)}, ` +
    `max combo ${avg((r) => r.st.maxCombo).toFixed(1)}, score ${avg((r) => r.st.score).toFixed(0)} | landings p/g/s ${avg((r) => r.q.perfect).toFixed(0)}/${avg((r) => r.q.good).toFixed(1)}/${avg((r) => r.q.sketchy).toFixed(1)} | end ${JSON.stringify(causes)}`);
  check(!causes.NaN, `${name}: no NaN`);
  if (opts.skill === 1) {
    const bad = res.filter((r) => r.cause && r.cause !== 'avalanche').length;
    check(bad === 0, `${name}: never crashes on the course itself (${bad})`);
    check(res.filter((r) => r.cause === 'avalanche').length <= Math.ceil(RUNS * 0.12), `${name}: rarely caught by the snow slide`);
  }
}
console.log(fails.length ? 'FAILURES:\n' + fails.join('\n') : 'ALL OK');
process.exitCode = fails.length ? 1 : 0;
