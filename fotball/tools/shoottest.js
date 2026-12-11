global.window = globalThis;
global.localStorage = { getItem: () => null, setItem: () => {} };
const fs = require('fs');
const dir = process.argv[2] || require('path').join(__dirname, '..'); // game folder (default: the folder above tools/)
for (const f of ['core', 'input', 'font', 'audio', 'music', 'data', 'sprites', 'match']) eval(fs.readFileSync(`${dir}/js/${f}.js`, 'utf8'));
const G = window.G;
const dist = +process.argv[3] || 150, frames = +process.argv[4] || 20, diff = +(process.argv[5] || 2);
const out = {};
for (let k = 0; k < 60; k++) {
  const M = G.createMatch({ home: G.TEAMS[0], away: G.TEAMS[21], humanHome: 0, humanAway: -1, weather: 'heavy', halfLen: 150, difficulty: diff });
  const t = M.teams[0], p = t.players[9];
  M.state = 'play'; M.restart = null;
  p.x = G.PITCH.PW - dist; p.y = G.PITCH.CY + (Math.random() * 120 - 60); p.dir = 0; M.ball.owner = p; M.ball.last = p; t.controlled = p;
  const pad = G.input.pads[0];
  let res = 'none', msgs = [];
  for (let f = 0; f < 200; f++) {
    pad.x = f < frames + 2 ? 1 : 0; pad.y = 0;
    pad.prevB = pad.b; pad.b = f >= 1 && f <= frames; pad.bP = f === 1; pad.bR = f === frames + 1; pad.a = false; pad.aP = false;
    M.update(1 / 60);
    if (M.msg && !msgs.includes(M.msg.text)) msgs.push(M.msg.text);
    if (M.state === 'goal') { res = 'goal'; break; }
    if (M.state === 'restart') { res = M.restart.type + (M.ball.z > 0 ? '' : ''); break; }
  }
  if (res === 'none') res = M.stats.saves[1] ? 'save' : (M.ball.owner ? 'owned:' + M.ball.owner.team.i : 'loose');
  const key = res + (msgs.length ? ' ' + msgs.filter(m => m !== 'GOAL!').join(',') : '');
  out[key] = (out[key] || 0) + 1;
}
console.log(dist, frames, out);
