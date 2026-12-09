// Byline shot with all players left in place (realistic): human gets ball at the byline and shoots immediately
const { G, team, pad, setPad } = require('./h.js');
const P = G.PITCH;
for (const diff of [0, 1, 2, 3]) {
  const out = {};
  for (let k = 0; k < 150; k++) {
    const M = G.createMatch({ home: team('ARS'), away: team('MUN'), humanHome: 0, humanAway: -1, weather: 'heavy', halfLen: 150, difficulty: diff });
    const t = M.teams[0], p = t.players[5];
    M.state = 'play'; M.restart = null;
    // let the teams take up an attacking shape with ARS on the ball on the right wing
    p.x = P.PW - 90; p.y = P.CY - 115; M.ball.owner = p; M.ball.last = p; t.controlled = p;
    for (let i = 0; i < 40; i++) { setPad(pad(0), { x: 1, y: 0.15 }); M.update(1 / 60); if (M.ball.owner !== p) break; }
    if (M.ball.owner !== p) { out.lostBall = (out.lostBall || 0) + 1; continue; }
    let res = 'none';
    const sx = p.x, sy = p.y;
    for (let f = 0; f < 200; f++) {
      const dx = P.PW - p.x, dy = P.CY - p.y, d = Math.hypot(dx, dy);
      setPad(pad(0), { x: dx / d, y: dy / d * 0.3, b: f >= 1 && f <= 12 });
      M.update(1 / 60);
      if (M.state === 'goal') { res = 'goal'; break; }
      if (M.state === 'restart') { res = M.restart.type; break; }
      if (M.ball.owner && M.ball.owner.team === M.teams[1]) { res = 'defended'; break; }
    }
    out[res] = (out[res] || 0) + 1;
  }
  console.log(G.DIFFICULTY[diff].name.padEnd(7), JSON.stringify(out));
}
