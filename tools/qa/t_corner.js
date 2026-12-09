// What does SHOOT (B) do on a corner / throw-in for the human? And throw-ins along the line.
const { G, team, pad, setPad, step } = require('./h.js');
const P = G.PITCH;
function mk() {
  return G.createMatch({ home: team('ARS'), away: team('LIV'), humanHome: 0, humanAway: -1, weather: 'heavy', halfLen: 150, difficulty: 1 });
}
function toCorner(M, top) {
  M.state = 'play'; M.restart = null;
  const b = M.ball; b.owner = null; b.x = P.PW + 4; b.y = top ? 40 : P.PH - 40; b.z = 0; b.vx = 50; b.vy = 0; b.last = M.teams[1].players[3];
  step(M, 1, {});
  if (!M.restart || M.restart.type !== 'corner') throw new Error('no corner ' + (M.restart && M.restart.type));
  while (M.restart && (M.restart.phase !== 'ready' || M.restart.readyT < 0.3)) step(M, 1, {});
}
let res = { shot: 0, cross: 0, outDirect: 0, goal: 0 };
for (let k = 0; k < 200; k++) {
  const M = mk();
  toCorner(M, k % 2 === 0);
  const shots0 = M.stats.shots[0];
  // hold B for 0.3 s with the stick neutral, then release
  step(M, 18, { b: true });
  step(M, 1, {});
  if (M.stats.shots[0] > shots0) res.shot++; else res.cross++;
  // follow for 3 s
  for (let i = 0; i < 180 && M.state === 'play'; i++) step(M, 1, {});
  if (M.state === 'goal') res.goal++;
  else if (M.state === 'restart' && (M.restart.type === 'goalkick' || M.restart.type === 'corner')) res.outDirect++;
}
console.log('corner + SHOOT (neutral stick):', res);

// throw-in along the touchline: stick pointing along the line toward a team-mate
function toThrow(M, top) {
  M.state = 'play'; M.restart = null;
  const b = M.ball; b.owner = null; b.x = 300; b.y = top ? -3 : P.PH + 3; b.z = 0; b.vx = 0; b.vy = top ? -10 : 10; b.last = M.teams[1].players[5];
  step(M, 1, {});
  if (!M.restart || M.restart.type !== 'throwin') throw new Error('no throw ' + (M.restart && M.restart.type));
  while (M.restart && (M.restart.phase !== 'ready' || M.restart.readyT < 0.3)) step(M, 1, {});
}
for (const [label, sx, sy] of [['along line (1,0)', 1, 0], ['shallow (1,0.2)', 1, 0.2], ['neutral', 0, 0], ['into pitch', 0, 1]]) {
  let r = { reThrownOpp: 0, ok: 0, other: 0 };
  for (let k = 0; k < 100; k++) {
    const M = mk();
    const top = k % 2 === 0;
    toThrow(M, top);
    const py = top ? sy : -sy;
    step(M, 6, { x: sx, y: py });
    step(M, 1, { x: sx, y: py, a: true });
    step(M, 4, { x: sx, y: py });
    if (M.state === 'restart' && M.restart.type === 'throwin' && M.restart.team.i === 1) r.reThrownOpp++;
    else if (M.state === 'play') r.ok++;
    else r.other++;
  }
  console.log('throw-in PASS', label, r);
}
