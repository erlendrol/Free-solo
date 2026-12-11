// Two players on one screen + ASSIST: seats, pad -> team mapping, shootout keeper input, assisted actions
const { G, team, pad, setPad } = require('./h.js');
const P = G.PITCH;
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) fails++; };
const mk = (o = {}) => G.createMatch(Object.assign({ home: team('ARS'), away: team('LIV'), humanHome: 0, humanAway: 1, twoPlayer: true, touch2p: true, weather: 'light', halfLen: 150, difficulty: 1 }, o));
const both = (M, a, b, n = 1) => { for (let i = 0; i < n; i++) { setPad(pad(0), a); setPad(pad(1), b); M.update(1 / 60); } };
function toPlay(M) { M.state = 'play'; M.restart = null; M.ball.owner = null; M.pass = null; }

// seats follow the ends, and swap at half-time
{
  const M = mk();
  ok(M.seat(M.teams[0]) === 0 && M.seat(M.teams[1]) === 1, 'first half: P1 left, P2 right');
  M.state = 'halftime'; M.startSecondHalf();
  ok(M.seat(M.teams[0]) === 1 && M.seat(M.teams[1]) === 0, 'second half: P1 right, P2 left');
  ok(M.msg && /SWAP SEATS/.test(M.msg.text), 'second half kick-off says swap seats');
}

// each pad moves only its own team's player
{
  const M = mk();
  toPlay(M);
  const c0 = M.teams[0].controlled, c1 = M.teams[1].controlled;
  c0.x = 200; c0.y = 150; c1.x = 500; c1.y = 330; M.ball.x = 367; M.ball.y = 40;
  for (const t of M.teams) t.manualT = 9;
  const x0 = c0.x, y1 = c1.y;
  both(M, { x: 0, y: 0 }, { x: 0, y: -1 }, 40);
  ok(Math.abs(M.teams[0].controlled.x - x0) < 3, `pad 1 does not move P1 (dx ${(M.teams[0].controlled.x - x0).toFixed(1)})`);
  ok(M.teams[1].controlled.y < y1 - 15, `pad 1 moves P2 up (dy ${(M.teams[1].controlled.y - y1).toFixed(1)})`);
  const x1 = M.teams[1].controlled.x, xx0 = M.teams[0].controlled.x;
  both(M, { x: 1, y: 0 }, { x: 0, y: 0 }, 40);
  ok(M.teams[0].controlled.x > xx0 + 15 && Math.abs(M.teams[1].controlled.x - x1) < 3, 'pad 0 moves only P1');
}

// shootout: seats frozen, the human keeper's stick picks the dive
{
  let guessed = 0, n = 0, seatsOk = true;
  for (let k = 0; k < 20; k++) {
    const M = mk({ needWinner: true });
    M.half = 2; for (const t of M.teams) t.side = 1 - t.side;
    M.state = 'prepens'; M.startShootout();
    const seat0 = M.teams.map((t) => M.seat(t)).join();
    let f = 0;
    while (M.state !== 'fulltime' && f < 60 * 120) {
      const kt = M.so ? M.teams[M.so.turn] : null;
      const want = k % 2 ? -1 : 1;
      const kick = M.state === 'restart' && M.restart && M.restart.readyT > 0.6;
      const kp = { a: kick }, gp = { y: want };
      if (kt && kt.human === 0) both(M, kp, gp); else both(M, gp, kp);
      if (M.penalty && M.penalty.kicked && !M.penalty.seen) { M.penalty.seen = true; n++; if (M.penalty.guess === want) guessed++; }
      if (M.so && M.teams.map((t) => M.seat(t)).join() !== seat0) seatsOk = false;
      f++;
    }
    if (M.state !== 'fulltime') seatsOk = false;
  }
  ok(seatsOk, 'shootout: seats never change and it finishes');
  ok(n > 50 && guessed === n, `shootout: keeper dives where the keeper's stick says (${guessed}/${n})`);
}

// assisted keeper with no input still dives somewhere
{
  let dives = 0, n = 0;
  for (let k = 0; k < 30; k++) {
    const M = mk({ needWinner: true, assist: [false, true] });
    M.state = 'prepens'; M.startShootout();
    let f = 0;
    while (M.state !== 'fulltime' && f < 60 * 120) {
      const kick = M.state === 'restart' && M.restart && M.restart.readyT > 0.6;
      const kt = M.so ? M.teams[M.so.turn] : null;
      if (kt && kt.human === 0) both(M, { a: kick }, {}); else both(M, {}, { a: kick });
      if (M.penalty && M.penalty.kicked && !M.penalty.seen && kt && kt.human === 0) { M.penalty.seen = true; n++; if (M.penalty.guess) dives++; }
      f++;
    }
  }
  ok(n > 20 && dives === n, `assisted keeper (no input) always picks a side (${dives}/${n})`);
}

// assisted actions
function setup(o) {
  const M = mk(Object.assign({ assist: [true, false], humanAway: -1, twoPlayer: false, touch2p: false, difficulty: 0 }, o));
  toPlay(M);
  return M;
}
{
  const M = setup();
  const t = M.teams[0], p = t.players[9];
  for (const q of t.opp.players) { q.x = 60 + q.idx * 3; q.y = 30; }
  p.x = 300; p.y = 200; M.ball.owner = p; t.controlled = p;
  const x0 = p.x;
  for (let i = 0; i < 90; i++) { setPad(pad(0), {}); M.update(1 / 60); }
  ok(M.ball.owner === p && p.x > x0 + 30, `no input + ball: dribbles toward goal (dx ${(p.x - x0).toFixed(0)})`);
}
{
  let shots = 0, passes = 0;
  for (let k = 0; k < 40; k++) {
    const M = setup();
    const t = M.teams[0], p = t.players[9];
    p.x = P.PW - 130; p.y = P.CY + (k % 2 ? 30 : -30); M.ball.owner = p; t.controlled = p;
    for (const q of t.opp.players) if (q.role !== 'GK') { q.x = 380; q.y = 40 + q.idx * 30; }
    const s0 = M.stats.shots[0], pa0 = M.stats.passes[0];
    setPad(pad(0), {}); M.update(1 / 60);
    setPad(pad(0), { a: k % 2 === 0, b: k % 2 === 1 }); M.update(1 / 60);
    if (M.stats.shots[0] > s0) shots++;
    if (M.stats.passes[0] > pa0) passes++;
  }
  ok(shots === 40, `button in range (130 px) = shot (${shots}/40)`);
}
{
  let passes = 0, fwd = 0;
  for (let k = 0; k < 40; k++) {
    const M = setup();
    const t = M.teams[0], p = t.players[6];
    p.x = 250; p.y = P.CY + (k % 3 - 1) * 60; M.ball.owner = p; t.controlled = p;
    const pa0 = M.stats.passes[0];
    setPad(pad(0), {}); M.update(1 / 60);
    setPad(pad(0), { a: k % 2 === 0, b: k % 2 === 1 }); M.update(1 / 60);
    if (M.stats.passes[0] > pa0) { passes++; if (M.pass && M.pass.target && M.pass.target.x > p.x - 12) fwd++; }
  }
  ok(passes === 40 && fwd >= 36, `button out of range = pass (${passes}/40), forward ${fwd}`);
}
{
  let switched = 0, slides = 0;
  for (let k = 0; k < 30; k++) {
    const M = setup();
    const t = M.teams[0], o = t.opp.players[7];
    o.x = 300; o.y = 200; M.ball.owner = o;
    const c = t.players[5]; c.x = 320; c.y = 210; t.controlled = c; t.manualT = 0;
    setPad(pad(0), {}); M.update(1 / 60);
    const before = t.controlled;
    setPad(pad(0), { b: true }); M.update(1 / 60);
    if (t.controlled !== before) switched++;
    for (let i = 0; i < 30; i++) { setPad(pad(0), { b: i % 2 === 0 }); M.update(1 / 60); if (t.players.some((p) => p.state === 'slide')) slides++; }
  }
  ok(slides === 0, `assisted side never slides (${slides})`);
  ok(switched >= 25, `button without the ball switches player (${switched}/30)`);
}
{
  // real stick input wins over the autopilot
  const M = setup();
  const t = M.teams[0], p = t.players[9];
  p.x = 300; p.y = 200; M.ball.owner = p; t.controlled = p;
  for (const q of t.opp.players) { q.x = 60 + q.idx * 3; q.y = 30; }
  const x0 = p.x;
  for (let i = 0; i < 60; i++) { setPad(pad(0), { x: -1, y: 0 }); M.update(1 / 60); }
  ok(p.x < x0 - 20, 'stick overrides the assisted dribble');
}
{
  // defending with the stick: aimed near the ball it is bent towards it, aimed clearly elsewhere it is left alone
  const dirAfter = (stickAng) => {
    const M = setup({ assist: [true, false] });
    const t = M.teams[0], o = t.opp.players[7], c = t.players[6];
    o.x = 400; o.y = 238; o.vx = o.vy = 0; M.ball.owner = o;
    c.x = 300; c.y = 238; t.controlled = c; t.manualT = 9;
    for (let i = 0; i < 6; i++) { setPad(pad(0), { x: Math.cos(stickAng), y: Math.sin(stickAng) }); M.update(1 / 60); }
    return Math.atan2(c.dvy, c.dvx);
  };
  const near = dirAfter(0.6), far = dirAfter(1.5);
  ok(Math.abs(near) < 0.4, `stick 34deg off the carrier is bent towards him (${(near * 57.3).toFixed(0)}deg)`);
  ok(Math.abs(far - 1.5) < 0.05, `stick 86deg off is followed exactly (${(far * 57.3).toFixed(0)}deg)`);
}
console.log(fails ? `${fails} FAILED` : 'ALL OK');
process.exit(fails ? 1 : 0);
