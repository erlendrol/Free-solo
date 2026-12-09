// Open-play shots: effect of holding the stick diagonally (aim + aftertouch) vs releasing after the kick
const { G, team, pad, setPad } = require('./h.js');
const P = G.PITCH;
function trial(dist, stick, holdAfter, frames) {
  const M = G.createMatch({ home: team('ARS'), away: team('WIM'), humanHome: 0, humanAway: -1, weather: 'heavy', halfLen: 150, difficulty: 1 });
  const t = M.teams[0], p = t.players[9];
  M.state = 'play'; M.restart = null;
  for (const q of M.players) if (q !== p && q.role !== 'GK') q.x = 150;
  p.x = P.PW - dist; p.y = P.CY; p.dir = 0; M.ball.owner = p; M.ball.last = p; t.controlled = p;
  let res = 'none', kicked = false;
  for (let f = 0; f < 200; f++) {
    if (!M.ball.owner) kicked = true;
    const s = !kicked || holdAfter ? stick : { x: 0, y: 0 };
    setPad(pad(0), { x: s.x, y: s.y, b: f >= 1 && f <= frames });
    M.update(1 / 60);
    if (M.state === 'goal') { res = 'goal'; break; }
    if (M.state === 'restart') { res = M.restart.type === 'goalkick' ? 'wide/over' : M.restart.type; break; }
    if (M.ball.owner === M.teams[1].players[0]) { res = 'caught'; break; }
  }
  return res;
}
for (const [label, st] of [['stick straight (1,0)', { x: 1, y: 0 }], ['stick up-right (.7,-.7)', { x: 0.71, y: -0.71 }], ['stick up (0,-1)', { x: 0, y: -1 }]]) {
  for (const holdAfter of [false, true]) {
    const out = {};
    for (let k = 0; k < 150; k++) { const r = trial(130, st, holdAfter, 14); out[r] = (out[r] || 0) + 1; }
    console.log(label.padEnd(26), holdAfter ? 'held after kick ' : 'released at kick', JSON.stringify(out));
  }
}
