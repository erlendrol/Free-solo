// Human kick-off with PASS and a neutral stick: who has the ball 1.5 s later?
const { G, team, pad, setPad } = require('./h.js');
const out = {};
for (let k = 0; k < 200; k++) {
  const M = G.createMatch({ home: team('ARS'), away: team('LIV'), humanHome: 0, humanAway: -1, weather: 'heavy', halfLen: 150, difficulty: 1 });
  M.placeKickoff(0);
  for (let i = 0; i < 30; i++) { setPad(pad(0), {}); M.update(1 / 60); }
  setPad(pad(0), { a: true }); M.update(1 / 60);
  const target = M.pass && M.pass.target ? M.pass.target.role : 'no target (kicked forward)';
  for (let i = 0; i < 90; i++) { setPad(pad(0), {}); M.update(1 / 60); }
  const own = M.ball.owner ? (M.ball.owner.team.i === 0 ? 'ours' : 'THEIRS') : 'loose';
  const key = target + ' -> ' + own;
  out[key] = (out[key] || 0) + 1;
}
console.log(out);
