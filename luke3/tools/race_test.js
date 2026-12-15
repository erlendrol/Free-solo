'use strict';
// NISSERENNET logic: course checks, unit checks, then many CPU-only races per CPU level with invariants on every
// step (no NaN, no sleds inside each other, no passing through each other on the ground, nobody stuck or rolling
// back, every race finishes), pack spread, race length, gates, the climbs (lead changes, fly-overs at the crest,
// crawling, speed into the climb), riders off the back of the screen (how long, how far, how often) and how often
// each sled wins (each sled once per race, random seats/grid).
// usage: node luke3/tools/race_test.js [races per level=600] [levels=0,1,2] [view=32]
//   view = metres from the leader to the back edge of the picture (phone portrait ~18, phone landscape ~45,
//   tablet ~70; the network race uses G.RACE_NET_VIEW)
const G = require('./load.js')();
const N = +process.argv[2] || 600;
const LEVELS = (process.argv[3] || '0,1,2').split(',').map(Number);
const VIEW = +process.argv[4] || 32;
const VC = G.RACE_SPEED.VCRAWL;
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('  FAIL ' + msg); } else console.log('  ok   ' + msg); };
const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const SL = G.SLED_ORDER;
const pct = (a, b) => (100 * a / Math.max(1, b)).toFixed(1);

// ---------- the course ----------
{
  let obst = 0, houses = 0, steps = 0, climbs = 0, heights = [], noCrest = 0, few = 0, flat = 0, det = true, steep = [], hill = 0;
  for (let n = 0; n < 200; n++) {
    const R = new G.Race({ seed: 500 + n, track: n % 4 });
    const T = R.t;
    if (T.gaps.length) det = false;
    obst += T.rocks.length + T.piles.length + T.rails.length + T.items.length;
    houses += T.houses.length; steps += T.cliffs.length;
    const cl = T.climbs.filter((c) => c.xc < R.XF);
    climbs += cl.length; if (cl.length < 3) few++;
    for (const c of cl) { heights.push(c.h); if (!T.crests.some((e) => Math.abs(e.x - c.xc) < 0.01)) noCrest++; }
    if (!(T.pieceAt(R.X0) && T.pieceAt(R.XF + 60))) flat++;
    // steep pitches (over ~40 degrees) after the ski jump
    let sp = 0, inS = false;
    for (let x = T.hill.x1; x < R.XF; x += 1) { const st = T.slope(x) > 0.82; if (st && !inS) sp++; inS = st; }
    steep.push(sp);
    // the ski jump: the in-run from the bench to the table, the edge a crest, a step down to the knoll, a long landing slope
    const H = T.hill;
    if (H.xTop < H.xs && H.xs < H.xt && T.h(H.xt + 0.01) - H.yt > H.lip - 0.01 && T.crests.some((e) => e.hill && Math.abs(e.x - H.xt) < 0.01) && H.dist(H.xl) > 70) hill++;
    const R3 = new G.Race({ seed: 500 + n, track: n % 4 });
    if (R3.t.pieces.length !== T.pieces.length || R3.t.climbs.length !== T.climbs.length) det = false;
  }
  console.log(`courses: 200 seeds, per race ${(climbs / 200).toFixed(1)} climbs (height p10/p50/p90 ${q(heights, 0.1).toFixed(1)} / ${q(heights, 0.5).toFixed(1)} / ${q(heights, 0.9).toFixed(1)} m), ${(houses / 200).toFixed(1)} houses, ${(steps / 200).toFixed(1)} drops/walls`);
  check(obst === 0, `no obstacles on any course: no ice, rocks, piles, rails or pickups (${obst})`);
  check(det, 'courses are deterministic and have no ravines');
  check(flat === 0, 'start and finish lie on the course');
  check(few === 0 && noCrest === 0, `every race has at least 3 climbs, each ending in a crest the sleds fly off (${few} short, ${noCrest} without)`);
  check(Math.min(...steep) >= 2, `every race has steep pitches (fewest ${Math.min(...steep)}, p50 ${q(steep, 0.5)})`);
  check(hill === 200, `every race starts with the ski jump: in-run, table edge, knoll, landing slope (${hill}/200)`);
}

// ---------- unit checks ----------
{
  const solo = (sleds, seed) => {
    const R = new G.Race({ seed: seed || 7, track: 0, sleds, viewBack: 1e9 });
    R.start();
    for (const r of R.riders.slice(2)) { R.place(r, R.X0 - 60 - r.seat * 5); r.fin = true; }
    return R;
  };
  // a heavy sled pushes a light one; the light one bumping into the heavy one loses more
  const R = solo(['ratt', 'rumpe', 'kjelke', 'kjelke']);
  const a = R.riders[0], b = R.riders[1];
  R.place(a, R.X0 + 30); R.place(b, R.X0 + 30 + (a.S.len + b.S.len) / 2 - 0.05);
  a.s = 16; b.s = 10; R.place(a, a.x); R.place(b, b.x);
  R.collide(1 / 240);
  check(b.s > 10.5 && a.s < 16, `heavy sled behind pushes the light one ahead (${a.s.toFixed(1)} / ${b.s.toFixed(1)} m/s)`);
  const R2 = solo(['rumpe', 'ratt', 'kjelke', 'kjelke']);
  const c = R2.riders[0], d = R2.riders[1];
  R2.place(c, R2.X0 + 30); R2.place(d, R2.X0 + 30 + (c.S.len + d.S.len) / 2 - 0.05);
  c.s = 16; d.s = 10; R2.place(c, c.x); R2.place(d, d.x);
  R2.collide(1 / 240);
  check(c.s < 12 && d.s < 12.5, `light sled behind bounces off the heavy one (${c.s.toFixed(1)} / ${d.s.toFixed(1)} m/s)`);
  // jumping over: a small sled in the air above a big one passes without a bump
  const R3 = solo(['rumpe', 'ratt', 'kjelke', 'kjelke']);
  const e = R3.riders[0], f = R3.riders[1];
  R3.place(f, R3.X0 + 30); f.s = 9; R3.place(f, f.x);
  R3.place(e, R3.X0 + 27); e.s = 15; R3.place(e, e.x);
  R3.press(0);
  let passed = false; const bumps0 = e.bumps;
  for (let i = 0; i < 240 * 2; i++) { R3.step(1 / 240); if (e.x > f.x + 1) { passed = true; break; } }
  check(passed && e.bumps === bumps0, 'a RUMPEBRETT jumping over a RATTKJELKE gets past it without a bump');
  // leapfrog: every sled over every sled (the two big ones over each other too), pressed anywhere in its window,
  // level with the other or catching up, slow or fast, on flat snow and on a downhill: in front of it when back on the
  // snow, and no faster than it was (or just faster than the other)
  {
    const V = G.RACE_VAULT;
    const trial = (sa, sb, v, dv, gap, slope) => {
      const R = new G.Race({ seed: 7, track: 0, sleds: [sa, sb, 'rumpe', 'rumpe'], viewBack: 1e9 });
      const piece = { kind: 'snow', surf: 'snow', x0: -1e6, x1: 1e6, y0: -1e6 * slope, y1: 1e6 * slope, m0: slope, m1: slope };
      const T = R.t;
      T.pieces = [piece]; T.pieceAt = () => piece; T.h = (x) => x * slope; T.slope = () => slope; T.edges = []; T.crests = [];
      R.XF = 1e6; R.gates = [];
      R.start();
      const A = R.riders[0], B = R.riders[1];
      for (const r of R.riders.slice(2)) { r.fin = true; r.x = 1e5 + r.seat * 10; r.y = T.h(r.x); }
      B.x = 0; B.s = v; A.s = v + dv; A.x = B.x - (A.S.len + B.S.len) / 2 - gap;
      for (const r of [A, B]) { r.y = T.h(r.x); R.setVx(r, r.s / Math.sqrt(1 + slope * slope)); }
      const s0 = A.s;
      R.press(0);
      const vault = A.vO === 1;
      for (let t = 0; t < 3; t += 1 / 240) {
        R.step(1 / 240);
        if (A.mode === 'ground' && t > 0.1) return { vault, ahead: A.x - B.x - (A.S.len + B.S.len) / 2, gain: A.s - Math.max(s0, B.s + V.lead) };
      }
      return { vault, ahead: -9, gain: 0 };
    };
    let n = 0, nv = 0, ok = 0, worst = 9, gain = -9;
    for (const sa of SL) for (const sb of SL) for (const slope of [0, 0.25]) for (const v of [9, 14, 20]) for (const dv of [-0.2, 0, 1, 3]) {
      const reach = V.reach0 + V.reachK * G.SLEDS[sa].hop + V.reachV * Math.max(0, dv);
      for (const f of [0, 0.5, 0.98]) {
        const r = trial(sa, sb, v, dv, reach * f, slope);
        n++; if (r.vault) nv++;
        if (r.ahead > -0.01) ok++;
        worst = Math.min(worst, r.ahead); gain = Math.max(gain, r.gain);
      }
    }
    check(nv === n && ok === n, `leapfrog: every sled over every sled from its whole window (flat and downhill): ${ok}/${n} in front when back on the snow (closest ${worst.toFixed(2)} m)`);
    check(gain < 0.8, `leapfrog: no speed from the arc (at most ${gain.toFixed(2)} m/s over what it had, or the other + ${V.lead})`);
    const big = trial('ratt', 'ratt', 14, 1, 0.4, 0), big2 = trial('kjelke', 'ratt', 14, 1, 0.4, 0), big3 = trial('ratt', 'kjelke', 14, 1, 0.4, 0);
    check(big.ahead > 0 && big2.ahead > 0 && big3.ahead > 0, `the big ones over each other on the flat: RATTKJELKE over RATTKJELKE ${big.ahead.toFixed(2)} m, TREKJELKE over RATTKJELKE ${big2.ahead.toFixed(2)} m, RATTKJELKE over TREKJELKE ${big3.ahead.toFixed(2)} m in front`);
    // a slower one does not get a leapfrog (it just hops), and the one in front can block: jumping right away (within
    // VAULT.block s) stops the jumper; later it is too late
    {
      const R = new G.Race({ seed: 7, track: 0, sleds: ['kjelke', 'kjelke', 'rumpe', 'rumpe'], viewBack: 1e9 });
      const piece = { kind: 'snow', surf: 'snow', x0: -1e6, x1: 1e6, y0: 0, y1: 0, m0: 0, m1: 0 };
      const T = R.t;
      T.pieces = [piece]; T.pieceAt = () => piece; T.h = () => 0; T.slope = () => 0; T.edges = []; T.crests = [];
      R.XF = 1e6; R.gates = [];
      const setup = (dv) => {
        R.start();
        const A = R.riders[0], B = R.riders[1];
        for (const r of R.riders.slice(2)) { r.fin = true; r.x = 1e5 + r.seat * 10; r.y = 0; }
        for (const r of [A, B]) { r.mode = 'ground'; r.stun = 0; r.vO = -1; r.vT = -9; r.jumped = false; r.coyote = 0; r.jcd = 0; }
        B.x = 0; B.s = 12; A.s = 12 + dv; A.x = -(A.S.len + B.S.len) / 2 - 0.8; A.y = 0; B.y = 0;
        R.setVx(A, A.s); R.setVx(B, B.s);
        return [A, B];
      };
      let [A] = setup(-1.5);
      R.press(0);
      const slowNo = A.vO !== 1;
      const runBlock = (late) => {
        const [A, B] = setup(1);
        const b0 = A.blocked;
        R.press(0);
        const v = A.vO === 1;
        for (let t = 0; t < 2; t += 1 / 240) { if (Math.abs(t - late) < 1 / 480) R.press(1); R.step(1 / 240); if (t > 0.3 && A.mode === 'ground') break; }
        return { v, blocked: A.blocked > b0, behind: A.x < B.x };
      };
      const early = runBlock(0.15), late = runBlock(G.RACE_VAULT.block + 0.15);
      check(slowNo, 'a slower sled behind gets no leapfrog');
      check(early.v && early.blocked && early.behind, `the one in front blocks a leapfrog by jumping right away (blocked ${early.blocked}, behind ${early.behind})`);
      check(late.v && !late.blocked && !late.behind, `jumping later than ${G.RACE_VAULT.block} s is too late (blocked ${late.blocked}, behind ${late.behind})`);
    }
  }
  // the small humps: flying off a hump and landing again neither brakes nor speeds a sled up (a lone rider, no catch-up,
  // nobody pressing; the landings on a climb's face are left out, they brake as before)
  {
    let n = 0, worst = 0, gain = 0;
    for (let s = 0; s < 8; s++) {
      const R = new G.Race({ seed: 300 + s, track: s % 4, sleds: ['kjelke', 'kjelke', 'kjelke', 'kjelke'], viewBack: 1e9 });
      R.start();
      const r = R.riders[0];
      for (const o of R.riders.slice(1)) { o.fin = true; o.x = -1e5; }
      R.catchup = () => 0;
      const T = R.t;
      R.place(r, T.hill.x1 + 2); r.s = 14; R.place(r, r.x);
      for (let k = 0; k < 240 * 120 && r.x < R.XF; k++) {
        const m0 = r.mode, v0 = Math.hypot(r.vx, r.vy);
        R.step(1 / 240);
        if (m0 === 'air' && r.mode === 'ground' && !(T.slope(r.x) < -0.05 && T.climbAt(r.x))) {
          n++; worst = Math.max(worst, v0 - r.s); gain = Math.max(gain, r.s - v0);
        }
      }
    }
    check(n > 300 && worst < 0.5 && gain < 0.3, `small humps: ${n} landings off the climbs keep the speed (lost at most ${worst.toFixed(2)} m/s, gained at most ${gain.toFixed(2)})`);
  }
  // the ski jump: riding off the table lands on the landing slope, a press at the edge flies further (past the K-point
  // for the light sleds), the length is reported
  {
    const H0 = new G.Race({ seed: 7, track: 0 }).t.hill;
    const jump = (id, press) => {
      const R = new G.Race({ seed: 7, track: 0, sleds: [id, id, id, id], viewBack: 1e9 });
      R.start();
      const r = R.riders[0];
      for (const o of R.riders.slice(1)) { o.fin = true; o.x = -1e5; }
      R.catchup = () => 0;
      R.place(r, R.X0 - 1); r.s = 5.5; R.place(r, r.x);
      const H = R.t.hill;
      for (let k = 0; k < 240 * 20; k++) {
        if (press && r.mode === 'ground' && r.x > H.xt - 0.5 && r.x < H.xt) R.press(0);
        R.step(1 / 240);
        const e = R.events.splice(0).find((ev) => ev.type === 'hill' && ev.seat === 0);
        if (e) return { d: e.d, land: r.x, slope: R.t.slope(r.x) };
      }
      return { d: 0, land: 0, slope: 0 };
    };
    const rows = SL.map((id) => [id, jump(id, false), jump(id, true)]);
    const onSlope = rows.every(([, a, b]) => a.land > H0.xt + 10 && a.land < H0.xl && b.land < H0.xl && a.slope > 0.6 && b.slope > 0.6);
    const further = rows.every(([, a, b]) => b.d > a.d + 8);
    check(onSlope && further, `ski jump: riding / pressing at the edge ${rows.map(([id, a, b]) => `${G.SLEDS[id].name} ${a.d.toFixed(0)} / ${b.d.toFixed(0)} m`).join(', ')} (all on the landing slope)`);
    // the CPU riders press at the edge
    let presses = 0, jumps = 0;
    for (let s = 0; s < 12; s++) {
      const R = new G.Race({ seed: 40 + s, track: s % 4, sleds: SL.slice() });
      const bots = [0, 1, 2, 3].map((seat) => new G.RaceBot(R, seat, s % 3));
      R.start();
      for (let k = 0; k < 60 * 25; k++) {
        for (const b of bots) b.update();
        R.update(1 / 60);
        for (const e of R.events.splice(0)) if (e.type === 'hill') { jumps++; if (e.d >= 44) presses++; }
      }
    }
    check(jumps >= 36 && presses / jumps > 0.5, `ski jump: the CPU riders press at the edge (${presses} of ${jumps} jumps past 44 m)`);
  }
  // hit from behind (same sleds): the one in front gets the whole exchange and a kick on top
  {
    const Rb = solo(['kjelke', 'kjelke', 'kjelke', 'kjelke']);
    const p = Rb.riders[0], q2 = Rb.riders[1];
    Rb.place(p, Rb.X0 + 30); Rb.place(q2, Rb.X0 + 30 + p.S.len - 0.05);
    p.s = 12; q2.s = 8; Rb.place(p, p.x); Rb.place(q2, q2.x);
    Rb.collide(1 / 240);
    check(q2.s > 11 && p.s < 10, `hit from behind: the one in front shoots off (${p.s.toFixed(1)} / ${q2.s.toFixed(1)} m/s, was 8)`);
  }
  // landing on another sled: on its front half a kick forward (it ends up ahead), on its back half braked (behind);
  // judged where it comes down (centres), and where it is when it is back on the snow. On a downhill too, where the
  // one below runs on while the other is in the air (it used to bounce high off the nose and end up behind).
  {
    const base = solo(['kjelke', 'kjelke', 'kjelke', 'kjelke'], 7);
    let xd = null;
    for (let x = base.X0 + 40; x < base.XF - 60 && xd == null; x += 0.5) {
      let ok = true;
      for (let k = -4; k <= 26 && ok; k++) { const m = base.t.slope(x + k); if (m < 0.15 || m > 0.5) ok = false; }
      if (ok) xd = x;
    }
    const land = (upId, lowId, off, vu, vl) => {
      const Rl = solo([upId, lowId, 'kjelke', 'kjelke'], 7);
      const U = Rl.riders[0], L = Rl.riders[1];
      L.s = vl; Rl.place(L, xd);
      U.mode = 'air'; U.x = xd + off * L.S.len; U.px = U.x; U.vx = vu; U.vy = 4; U.jumped = true; U.coyote = 9;
      U.y = Rl.t.h(U.x) - (L.S.hgt * 0.85 + 0.6);
      let front = null;
      for (let k = 0; k < 240 * 2; k++) {
        Rl.step(1 / 240);
        const ev = Rl.events.splice(0);
        for (const e of ev) if (e.type === 'stomp' && front == null) front = e.front;
        if (front != null && U.mode === 'ground') break;
      }
      return { front, d: U.x - L.x };
    };
    const fr = [], bk = [];
    for (const [u2, l2] of [['kjelke', 'kjelke'], ['rumpe', 'ratt'], ['ratt', 'rumpe']]) {
      for (const off of [-0.45, -0.15, 0.15, 0.45]) for (const [vu, vl] of [[9, 9], [11, 8], [8, 11]]) {
        const r = land(u2, l2, off, vu, vl);
        if (r.front === true) fr.push(r.d); else if (r.front === false) bk.push(r.d);
      }
    }
    check(xd != null && fr.length > 6 && Math.min(...fr) > 0, `landing on the front half of a sled (downhill): ahead of it when back on the snow (${fr.length} landings, closest ${Math.min(...fr).toFixed(1)} m ahead)`);
    check(xd != null && bk.length > 6 && Math.max(...bk) < 0, `landing on the back half: braked, behind it when back on the snow (${bk.length} landings, closest ${(-Math.max(...bk)).toFixed(1)} m behind)`);
  }
  // the big ones are big: block, mass and jump in the expected order
  const S = SL.map((id) => G.SLEDS[id]);
  check(S.every((s, i) => i === 0 || (s.len < S[i - 1].len && s.mass < S[i - 1].mass && s.jump > S[i - 1].jump)),
    `sizes: ${S.map((s) => `${s.name} ${s.len} m / ${s.mass} / jump ${s.jump}`).join(', ')}`);
  // the leader is held back a little, the ones behind helped, more of both on a climb
  const R4 = new G.Race({ seed: 7, track: 0 });
  R4.start();
  const ld = R4.lead();
  const lr = R4.riders[ld.seat], back = R4.riders.find((r) => r !== lr);
  check(R4.catchup(lr, ld) < 0 && R4.catchup(back, ld) > 0 && R4.catchup(lr, ld, true) < R4.catchup(lr, ld) && R4.catchup(back, ld, true) > R4.catchup(back, ld),
    'catch-up: leader slowed, the others helped, both more on a climb');
  // a climb: arriving slowly, the nisse kicks to the top at walking pace (never stops, never rolls back);
  // hopping up the climb is no faster than kicking
  {
    const base = solo(['kjelke', 'kjelke', 'kjelke', 'kjelke'], 21);
    const cl = base.t.climbs[1];
    const run = (hop) => {
      const Rc = solo(['kjelke', 'kjelke', 'kjelke', 'kjelke'], 21);
      Rc.riders[1].fin = true;
      const r = Rc.riders[0]; r.s = 6; Rc.place(r, cl.x0 + 1);
      let minS = 99, minVx = 99, t = 0, kicks = 0;
      while (r.x < cl.xc && t < 30) {
        if (hop && r.mode === 'ground') Rc.press(0);
        Rc.step(1 / 240); t += 1 / 240;
        if (r.mode === 'ground') minS = Math.min(minS, r.s);
        minVx = Math.min(minVx, r.vx);
        kicks = r.kicks;
      }
      return { t, minS, minVx, kicks };
    };
    const k = run(false), h = run(true);
    check(k.t < 30 && k.minS >= VC - 1e-9 && k.minVx > 0 && k.kicks > 0, `a slow nisse kicks up a ${cl.h.toFixed(1)} m climb in ${k.t.toFixed(1)} s (never below ${VC} m/s, ${k.kicks} kicks)`);
    check(h.t >= k.t - 0.25, `hopping up the climb is no faster than kicking (${h.t.toFixed(1)} s vs ${k.t.toFixed(1)} s)`);
  }
  // no input at all: still everyone gets to the finish
  const R5 = new G.Race({ seed: 99, track: 2 });
  const bot = new G.RaceBot(R5, 3, 1);
  R5.start();
  let k = 0;
  while (!R5.over && k++ < 60 * 220) { bot.update(); R5.update(1 / 60); }
  const idle = R5.riders.slice(0, 3);
  check(R5.over && R5.order.length === 4, `a race with three riders who never press finishes (${R5.runT.toFixed(0)} s, respawns ${idle.map((r) => r.respawns).join('/')})`);
  // the network race: a copy that only gets the host's presses and a snapshot now and then keeps up exactly
  {
    const mk = () => new G.Race({ seed: 4711, track: 1, sleds: ['rumpe', 'ratt', 'kjelke', 'akebrett'], grid: [2, 0, 3, 1], viewBack: G.RACE_NET_VIEW });
    const A = mk(), B = mk(), bots = [0, 1, 2, 3].map((s) => new G.RaceBot(A, s, 2));
    const pressA = A.press.bind(A), presses = [];
    A.press = (seat) => { presses.push(seat); pressA(seat); };
    A.start(); B.start();
    let maxD = 0, k = 0, same = true;
    while (!A.over && k++ < 60 * 200) {
      for (const b of bots) b.update();
      for (const s of presses) B.press(s);
      presses.length = 0;
      A.update(1 / 60); B.update(1 / 60);
      for (let i = 0; i < 4; i++) maxD = Math.max(maxD, Math.abs(A.riders[i].x - B.riders[i].x), Math.abs(A.riders[i].y - B.riders[i].y));
      if (k % 3 === 0) B.load(JSON.parse(JSON.stringify(A.snap())));
    }
    for (let i = 0; i < 4; i++) for (const key of ['x', 'y', 'vx', 's', 'mode', 'fin', 'place', 'pts']) if (A.riders[i][key] !== B.riders[i][key]) same = false;
    check(A.over && same && maxD < 1e-9 && JSON.stringify(A.snap()) === JSON.stringify(B.snap()), `network copy of a race (presses + a snapshot every 50 ms through JSON) stays identical (max gap ${maxD.toExponential(1)} m)`);
  }
}

// ---------- many races ----------
for (const level of LEVELS) {
  const t0 = Date.now();
  const win = {}, first = {}, gates = {}, resp = {}, bumps = {}, stomps = {}, jumps = {}, flys = {}, vaults = {};
  for (const s of SL) { win[s] = 0; first[s] = 0; gates[s] = 0; resp[s] = 0; bumps[s] = 0; stomps[s] = 0; jumps[s] = 0; flys[s] = 0; vaults[s] = 0; }
  const durs = [], spreads = [], inLead = [], inBack = [], offEp = [], offFar = [];
  let offT = 0, riderT = 0;
  let nan = 0, overlap = 0, tunnel = 0, unfinished = 0, gatesTaken = 0, steps = 0, back = 0, stuck = 0;
  let climbsN = 0, leadChange = 0, flyLead = 0, crawl = 0;
  const rng = G.RNG(4242 + level);
  for (let n = 0; n < N; n++) {
    const perm = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    const grid = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [grid[i], grid[j]] = [grid[j], grid[i]]; }
    const R = new G.Race({ seed: 10000 * level + n, track: n % 4, sleds: perm.map((i) => SL[i]), grid, viewBack: VIEW });
    const epT = [0, 0, 0, 0];
    const bots = [0, 1, 2, 3].map((s) => new G.RaceBot(R, s, level));
    R.start();
    const CL = R.t.climbs.filter((c) => c.x1 < R.XF).map((c) => ({ c, st: 0, lin: -1, fly: false, crawl: false, wait: null }));
    let frames = 0, lastT = 0;
    const lastX = R.riders.map((r) => r.x);
    const prev = R.riders.map((r) => ({ x: r.x, mode: r.mode, resp: r.respawns }));
    while (!R.over && frames < 60 * 230) {
      for (const b of bots) b.update();
      // physics substeps one by one so every step is checked
      for (let i = 0; i < 4 && !R.over; i++) {
        const ld0 = R.lead().seat;
        R.step(1 / 240); steps++;
        const rs = R.riders;
        for (const r of rs) {
          if (!r.fin) { riderT += 1 / 240; if (r.off) { offT += 1 / 240; epT[r.seat] += 1 / 240; } else if (epT[r.seat] > 0) { offEp.push(epT[r.seat]); epT[r.seat] = 0; } }
          if (!Number.isFinite(r.x + r.y + r.vx + r.vy + r.s)) nan++;
          if (!r.fin && (r.vx <= 0 || (r.mode === 'ground' && r.s < VC - 1e-9))) back++;
        }
        for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
          const A = rs[a], B = rs[b];
          const lo = A.x < B.x ? A : B, hi = lo === A ? B : A;
          const minD = (A.S.len + B.S.len) / 2;
          const hl = R.lift(lo), hh = R.lift(hi);           // heights above the ground under each sled
          const vert = hl < hh + hi.S.hgt * 0.85 - 0.02 && hh < hl + lo.S.hgt * 0.85 - 0.02;
          if (hi.x - lo.x < minD - 0.06 && vert && A.vO !== B.seat && B.vO !== A.seat) overlap++;     // (a leapfrog goes over)
          // order swap between two riders who were both on the ground the whole time = tunnelling
          const pa = prev[a], pb = prev[b];
          if (pa.mode === 'ground' && pb.mode === 'ground' && A.mode === 'ground' && B.mode === 'ground' && pa.resp === A.respawns && pb.resp === B.respawns) {
            if (Math.sign(pa.x - pb.x) * Math.sign(A.x - B.x) < 0 && Math.abs(A.x - B.x) > 0.05) tunnel++;
          }
        }
        for (let i2 = 0; i2 < 4; i2++) { const r = rs[i2]; prev[i2].x = r.x; prev[i2].mode = r.mode; prev[i2].resp = r.respawns; }
        // the climbs: who leads in and out, fly-overs of the leader around the crest, crawling, speed at the foot
        for (const e of R.events) if (e.type === 'flyover' && e.other === ld0) for (const o of CL) if (o.st === 1 && e.x >= o.c.xc - 3 && e.x <= o.c.x1) o.fly = true;
        R.events.length = 0;
        const ld = R.lead();
        for (const o of CL) {
          if (o.st === 0 && ld.x >= o.c.x0) {
            o.st = 1; o.lin = ld.seat;
            const L = rs[ld.seat]; inLead.push(L.mode === 'ground' ? L.s : L.vx);
            o.wait = rs.filter((r) => r !== L && !r.fin).map((r) => r.seat);
          }
          if (o.st !== 1) continue;
          for (const r of rs) if (r.mode === 'ground' && r.x >= o.c.x0 && r.x <= o.c.xc && r.s <= VC + 0.05) o.crawl = true;
          for (let w = o.wait.length - 1; w >= 0; w--) { const r = rs[o.wait[w]]; if (r.x >= o.c.x0) { inBack.push(r.mode === 'ground' ? r.s : r.vx); o.wait.splice(w, 1); } }
          if (ld.x >= o.c.x1) { o.st = 2; climbsN++; if (ld.seat !== o.lin) leadChange++; if (o.fly) flyLead++; if (o.crawl) crawl++; }
        }
      }
      frames++;
      if (frames % 30 === 0) {
        const xs = R.riders.filter((r) => !r.fin).map((r) => r.x);
        if (xs.length > 1) spreads.push(Math.max(...xs) - Math.min(...xs));
      }
      if (R.runT - lastT >= 2) { R.riders.forEach((r, i) => { if (!r.fin && r.x - lastX[i] < 2) stuck++; lastX[i] = r.x; }); lastT = R.runT; }
    }
    if (!R.over || R.order.length !== 4) unfinished++;
    for (const e of epT) if (e > 0) offEp.push(e);
    for (const r of R.riders) offFar.push(r.offMax);
    durs.push(R.runT);
    const st = R.standings();
    win[st[0].S.id]++;
    first[R.riders[R.order[0]].S.id]++;
    gatesTaken += R.gates.filter((g) => g.owner >= 0).length;
    for (const r of R.riders) { gates[r.S.id] += r.gatePts; resp[r.S.id] += r.respawns; bumps[r.S.id] += r.bumps; stomps[r.S.id] += r.stomps; jumps[r.S.id] += r.jumps; flys[r.S.id] += r.flyovers; vaults[r.S.id] += r.vaults; }
  }
  const lv = G.RACE_LEVELS[level].name;
  console.log(`\n${N} CPU races at ${lv} (${((Date.now() - t0) / 1000).toFixed(0)} s, ${steps} checked steps)`);
  console.log(`  race length p10/p50/p90 ${q(durs, 0.1).toFixed(1)} / ${q(durs, 0.5).toFixed(1)} / ${q(durs, 0.9).toFixed(1)} s; pack spread p50/p95/max ${q(spreads, 0.5).toFixed(1)} / ${q(spreads, 0.95).toFixed(1)} / ${spreads.reduce((a, b) => Math.max(a, b), 0).toFixed(1)} m; gates taken ${(gatesTaken / N).toFixed(2)}/4`);
  console.log(`  off the back of the screen (${VIEW} m behind the leader): ${pct(offT, riderT)}% of the time, ${(offEp.length / N).toFixed(2)} times per race; time out p50/p90/max ${q(offEp, 0.5).toFixed(1)} / ${q(offEp, 0.9).toFixed(1)} / ${offEp.reduce((a, b) => Math.max(a, b), 0).toFixed(1)} s; furthest out p99/max ${q(offFar, 0.99).toFixed(1)} / ${offFar.reduce((a, b) => Math.max(a, b), 0).toFixed(1)} m`);
  console.log(`  climbs ${climbsN} (${(climbsN / N).toFixed(1)} per race): lead changes ${pct(leadChange, climbsN)}%, the leader passed in the air at the crest ${pct(flyLead, climbsN)}%, someone kicks along at walking pace ${pct(crawl, climbsN)}%; speed at the foot: leader ${avg(inLead).toFixed(1)}, the others ${avg(inBack).toFixed(1)} m/s`);
  for (const s of SL) {
    console.log(`  ${G.SLEDS[s].name.padEnd(11)} wins ${(100 * win[s] / N).toFixed(1).padStart(4)}%  first over the line ${(100 * first[s] / N).toFixed(1).padStart(4)}%  gates ${(gates[s] / N).toFixed(2)}  jumps ${(jumps[s] / N).toFixed(1)}  fly-overs ${(flys[s] / N).toFixed(1)}  leapfrogs ${(vaults[s] / N).toFixed(1)}  bumps ${(bumps[s] / N).toFixed(1)}  stomps ${(stomps[s] / N).toFixed(1)}`);
  }
  check(nan === 0, `${lv}: no NaN (${nan})`);
  check(unfinished === 0, `${lv}: every race finishes with all four placed (${unfinished} not)`);
  check(overlap === 0, `${lv}: no two sleds inside each other (${overlap} steps)`);
  check(tunnel === 0, `${lv}: nobody passes through a sled on the ground (${tunnel})`);
  check(back === 0 && stuck === 0, `${lv}: nobody stops or rolls back (${back} steps below ${VC} m/s or backwards, ${stuck} riders under 2 m in 2 s)`);
  check(q(durs, 0.5) >= 60 && q(durs, 0.5) <= 90, `${lv}: races take 60-90 s (p50 ${q(durs, 0.5).toFixed(1)} s)`);
  check(q(spreads, 0.5) < 20 && q(spreads, 0.95) < Math.max(40, VIEW + 12), `${lv}: the pack stays together (p50 ${q(spreads, 0.5).toFixed(1)} m, p95 ${q(spreads, 0.95).toFixed(1)} m)`);
  const nResp = SL.reduce((a, s) => a + resp[s], 0), epMax = offEp.reduce((a, b) => Math.max(a, b), 0);
  check(nResp === 0, `${lv}: nobody is moved back into the picture: riders off the screen ride back in by themselves (${nResp} moves)`);
  check(q(offEp, 0.9) < 6 && epMax < 20, `${lv}: a rider off the screen is back soon (p90 ${q(offEp, 0.9).toFixed(1)} s, longest ${epMax.toFixed(1)} s)`);
  check(flyLead / climbsN >= 0.04 && flyLead / climbsN <= 0.3, `${lv}: the leader is passed in the air at a crest sometimes, not always (${pct(flyLead, climbsN)}% of climbs)`);
  check(avg(inBack) > avg(inLead), `${lv}: the catch-up help shows as more speed into the climb (${avg(inBack).toFixed(1)} vs ${avg(inLead).toFixed(1)} m/s)`);
  const rates = SL.map((s) => win[s] / N);
  check(rates.every((r) => r >= 0.17 && r <= 0.33), `${lv}: every sled wins 17-33 % (${rates.map((r) => (100 * r).toFixed(1)).join(' / ')})`);
}
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
