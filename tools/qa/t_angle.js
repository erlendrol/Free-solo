// Shots from acute angles / the byline vs central shots, per difficulty. Keeper reaction relies on ball.vx toward goal.
const { G, team, pad, setPad, step } = require('./h.js');
const P = G.PITCH;
function trial(diff, px, py, frames) {
  const M = G.createMatch({ home: team('ARS'), away: team('WIM'), humanHome: 0, humanAway: -1, weather: 'heavy', halfLen: 150, difficulty: diff });
  const t = M.teams[0], p = t.players[9];
  M.state = 'play'; M.restart = null;
  // move everybody else away so only the keeper matters
  for (const q of M.players) if (q !== p && q.role !== 'GK') { q.x = 200; q.y = q.y; }
  p.x = px; p.y = py; p.dir = Math.atan2(P.CY - py, P.PW - px); M.ball.owner = p; M.ball.last = p; t.controlled = p;
  const k = M.teams[1].players[0];
  // let the keeper settle 0.5 s
  for (let i = 0; i < 30; i++) { p.x = px; p.y = py; setPad(pad(0), {}); M.update(1 / 60); }
  let res = 'none';
  const dx = P.PW - px, dy = P.CY - py, d = Math.hypot(dx, dy);
  for (let f = 0; f < 200; f++) {
    setPad(pad(0), { x: dx / d, y: dy / d, b: f >= 1 && f <= frames });
    M.update(1 / 60);
    if (M.state === 'goal') { res = 'goal'; break; }
    if (M.state === 'restart') { res = M.restart.type; break; }
    if (M.ball.owner === k) { res = 'caught'; break; }
  }
  return res;
}
for (const diff of [1, 2, 3]) {
  for (const [label, px, py] of [['central 120px', P.PW - 120, P.CY], ['angle 45deg 110px', P.PW - 80, P.CY - 80], ['byline 30px wide', P.PW - 12, P.CY - 60], ['byline 70px wide', P.PW - 10, P.CY - 100]]) {
    const out = {};
    for (let k = 0; k < 120; k++) { const r = trial(diff, px, py, 12); out[r] = (out[r] || 0) + 1; }
    console.log(G.DIFFICULTY[diff].name.padEnd(6), label.padEnd(20), JSON.stringify(out));
  }
}
