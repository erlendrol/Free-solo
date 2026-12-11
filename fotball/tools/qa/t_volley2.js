const { G, team, pad, setPad } = require('./h.js');
const P = G.PITCH;
const out = {};
for (let k = 0; k < 200; k++) {
  const M = G.createMatch({ home: team('ARS'), away: team('WIM'), humanHome: 0, humanAway: -1, weather: 'light', halfLen: 150, difficulty: 1 });
  const t = M.teams[0];
  M.state = 'play'; M.restart = null;
  const a = t.players[6];
  for (const q of M.teams[1].players) if (q.role !== 'GK') q.x = 60;
  a.x = 420; a.y = P.CY;
  M.ball.owner = a; M.ball.last = a; t.controlled = a; a.dir = 0; M.ball.x = a.x + 4; M.ball.y = a.y;
  const tgt = t.players[9]; tgt.x = 540; tgt.y = P.CY + 25; tgt.vx = tgt.vy = 0;
  setPad(pad(0), { x: 1, y: 0 }); M.update(1 / 60);
  setPad(pad(0), { x: 1, y: 0, a: true }); M.update(1 / 60);
  setPad(pad(0), { x: 1, y: 0 }); M.update(1 / 60);
  const b = M.pass && M.pass.target;
  if (!b) { out.nopass = (out.nopass || 0) + 1; continue; }
  let res = 'none', slid = false, pressed = false;
  for (let f = 0; f < 150; f++) {
    const d = Math.hypot(M.ball.x - b.x, M.ball.y - b.y);
    if (M.pass && M.pass.target === b && d < 35) pressed = true;
    setPad(pad(0), { x: 0, y: 0, b: pressed });
    M.update(1 / 60);
    if (b.state === 'slide') slid = true;
    if (M.lastShot && M.lastShot.team === t) { res = 'VOLLEY (shot)'; break; }
    if (M.ball.owner === b && res === 'none') res = 'received (no volley)';
  }
  const key = res + (slid ? ' + receiver did a SLIDE TACKLE' : '') + (pressed ? '' : ' (never pressed)');
  out[key] = (out[key] || 0) + 1;
}
console.log(out);
