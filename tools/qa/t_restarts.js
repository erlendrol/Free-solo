// Human restarts with PASS (A) and a neutral stick: who has the ball 1.5 s later? (vs the same situation for the CPU)
const { G, team, pad, setPad } = require('./h.js');
const P = G.PITCH;
function setup(M, kind) {
  M.state = 'play'; M.restart = null;
  const b = M.ball; b.owner = null; b.z = 0; b.vz = 0;
  const opp = M.teams[1].players[5];
  if (kind === 'throwin') { b.x = 200 + Math.random() * 300; b.y = Math.random() < 0.5 ? -3 : P.PH + 3; b.vx = 0; b.vy = b.y < 0 ? -5 : 5; b.last = opp; }
  if (kind === 'corner') { b.x = P.PW + 4; b.y = Math.random() < 0.5 ? 40 : P.PH - 40; b.vx = 30; b.vy = 0; b.last = M.teams[1].players[3]; }
}
for (const kind of ['throwin', 'corner']) {
  const out = {};
  for (let k = 0; k < 200; k++) {
    const M = G.createMatch({ home: team('ARS'), away: team('LIV'), humanHome: 0, humanAway: -1, weather: 'heavy', halfLen: 150, difficulty: 1 });
    setup(M, kind);
    setPad(pad(0), {}); M.update(1 / 60);
    if (!M.restart || M.restart.type !== kind) { out.setupFail = (out.setupFail || 0) + 1; continue; }
    while (M.restart && (M.restart.phase !== 'ready' || M.restart.readyT < 0.4)) { setPad(pad(0), {}); M.update(1 / 60); }
    setPad(pad(0), { a: true }); M.update(1 / 60);
    let first = null;
    for (let i = 0; i < 150; i++) { setPad(pad(0), {}); M.update(1 / 60); if (!first && M.ball.owner) first = M.ball.owner.team.i === 0 ? 'ours' : 'THEIRS'; if (M.state !== 'play') break; }
    const key = 'first touch: ' + (first || (M.state !== 'play' ? M.state + ':' + (M.restart ? M.restart.type : '') : 'none'));
    out[key] = (out[key] || 0) + 1;
  }
  console.log(kind.padEnd(8), JSON.stringify(out));
}
