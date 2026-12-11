// Can a fast shot tunnel through a goal post? Fire balls at the right-hand post at various speeds/offsets.
const { G, team, pad, setPad } = require('./h.js');
const P = G.PITCH;
const res = {};
for (const speed of [120, 200, 280, 345]) {
  const out = { post: 0, goal: 0, goalkick: 0, corner: 0, other: 0 };
  let tunnelled = 0, inZone = 0;
  for (let k = 0; k < 400; k++) {
    const M = G.createMatch({ home: team('ARS'), away: team('WIM'), humanHome: -1, humanAway: -1, weather: 'frost', halfLen: 150, difficulty: 2 });
    M.state = 'play'; M.restart = null;
    for (const q of M.players) { q.x = 200; q.y = 50 + q.idx * 30; } // clear the area incl. keepers
    const off = -2.6 + (k / 400) * 5.2; // crossing-point offset from the post centre (post radius 2.6)
    const yCross = P.CY - P.GOAL_HW + off;
    const b = M.ball; b.owner = null; b.last = M.teams[0].players[9]; b.z = 0; b.vz = 0;
    b.vx = speed; b.vy = 0; b.x = P.PW - 40 - Math.random() * 6; b.y = yCross;
    let r = 'other', bounced = false;
    for (let f = 0; f < 90; f++) {
      const vx0 = b.vx;
      M.update(1 / 60);
      if ((b.vx < 0 && vx0 > 0) || (Math.abs(b.vy) > 5 && b.x < P.PW + 0.5)) bounced = true;
      if (M.state === 'goal') { r = 'goal'; break; }
      if (M.state === 'restart') { r = M.restart.type; break; }
    }
    if (bounced && r !== 'goal') r = 'post';
    inZone++;
    if (!bounced) tunnelled++;
    out[r in out ? r : 'other']++;
  }
  console.log(`speed ${speed}px/s (${(speed / 60).toFixed(1)} px/frame): balls aimed inside the post's radius ->`, JSON.stringify(out), `| no post contact at all: ${(tunnelled / inZone * 100).toFixed(0)}%`);
}
