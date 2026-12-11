global.window = globalThis;
global.localStorage = { getItem: () => null, setItem: () => {} };
const fs = require('fs');
for (const f of ['core', 'input', 'font', 'audio', 'music', 'data', 'sprites', 'match']) eval(fs.readFileSync(`${process.argv[2] || require('path').join(__dirname, '..')}/js/${f}.js`, 'utf8'));
const G = window.G;
const P = G.PITCH;
for (const diff of [0, 1, 2, 3]) {
  let ga = 0, gf = 0, tk = 0, shots = 0, cshots = 0, poss = 0, possC = 0;
  for (let m = 0; m < 5; m++) {
    const M = G.createMatch({ home: G.TEAMS[m * 3], away: G.TEAMS[m * 3 + 2], humanHome: 0, humanAway: -1, weather: 'heavy', halfLen: 150, difficulty: diff });
    let f = 0, hold = 0;
    while (M.state !== 'fulltime' && f < 60 * 400) {
      if (M.state === 'halftime') M.startSecondHalf();
      if (M.state === 'replay') M.skipReplay();
      const t = M.teams[0], pad = G.input.pads[0], c = t.controlled;
      pad.prevA = pad.a; pad.prevB = pad.b;
      pad.x = pad.y = 0; pad.a = pad.b = pad.aP = pad.bP = pad.aR = pad.bR = false;
      if (c && M.state === 'play') {
        const gx = t.side === 0 ? P.PW : 0;
        if (M.ball.owner === c) {
          const dx = gx - c.x, dy = P.CY - c.y, d = Math.hypot(dx, dy);
          pad.x = dx / d; pad.y = dy / d;
          // pass when an opponent is very close, sometimes
          let near = 1e9; for (const q of t.opp.players) near = Math.min(near, Math.hypot(q.x - c.x, q.y - c.y));
          if (d < 170) { hold++; pad.b = hold < 18; if (hold === 1) pad.bP = true; if (hold === 18) { pad.bR = true; hold = 0; } }
          else if (near < 12 && Math.random() < 0.05) { pad.a = pad.aP = true; }
        } else {
          hold = 0;
          const dx = M.ball.x - c.x, dy = M.ball.y - c.y, d = Math.hypot(dx, dy) || 1;
          pad.x = dx / d; pad.y = dy / d;
        }
      }
      if (M.state === 'restart' && M.restart.phase === 'ready' && M.restart.team === t && M.restart.readyT > 0.8) { pad.a = pad.aP = true; }
      M.update(1 / 60); f++;
    }
    ga += M.teams[1].score; gf += M.teams[0].score; tk += M.stats.tackles[0]; shots += M.stats.shots[0]; cshots += M.stats.shots[1];
    poss += M.stats.poss[0]; possC += M.stats.poss[1];
  }
  console.log(G.DIFFICULTY[diff].name.padEnd(7), 'simple bot: for', gf, 'against', ga, '| shots', shots, 'vs', cshots, '| tackles', tk, '| poss', (poss / (poss + possC) * 100).toFixed(0) + '%');
}
