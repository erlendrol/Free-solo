// Headless penalty shootout test (CPU v CPU)
global.window = globalThis;
global.localStorage = { getItem: () => null, setItem: () => {} };
const fs = require('fs');
const dir = process.argv[2] || require('path').join(__dirname, '..'); // game folder (default: the folder above tools/)
for (const f of ['core', 'input', 'font', 'audio', 'music', 'data', 'sprites', 'match']) eval(fs.readFileSync(`${dir}/js/${f}.js`, 'utf8'));
const G = window.G;
let tally = { kicks: 0, goals: 0 }, wins = [0, 0], conv = [[0, 0], [0, 0]], firstWins = 0;
for (let m = 0; m < (+process.argv[3] || 30); m++) {
  const M = G.createMatch({ home: G.TEAMS[m % 22], away: G.TEAMS[(m + 5) % 22], humanHome: -1, humanAway: -1, weather: 'heavy', halfLen: 30, difficulty: 2, needWinner: true });
  M.half = 2; M.teams[0].score = M.teams[1].score = 0;
  M.state = 'play'; M.restart = null; M.ball.owner = null; M.clock = 999; M.ball.x = 367; M.ball.y = 238;
  let f = 0;
  while (M.state !== 'fulltime' && f < 60 * 300) {
    if (M.state === 'prepens' && M.stateT > 1) M.startShootout();
    M.update(1 / 60); f++;
  }
  const k = M.so.kicks;
  tally.kicks += k[0].length + k[1].length;
  tally.goals += k[0].filter(Boolean).length + k[1].filter(Boolean).length;
  wins[M.winner()]++; for (const i of [0, 1]) { conv[i][0] += k[i].filter(Boolean).length; conv[i][1] += k[i].length; } if (M.winner() === M.firstKick) firstWins++;
  if (m < 6) console.log(M.teams[0].def.id, k[0].map((x) => (x ? 'o' : 'x')).join(''), '|', M.teams[1].def.id, k[1].map((x) => (x ? 'o' : 'x')).join(''), '-> winner', M.teams[M.winner()].def.id, 'state', M.state, 'secs', (f / 60).toFixed(0));
}
console.log('per team', JSON.stringify(conv), 'first kicker wins', firstWins, 'conversion', (tally.goals / tally.kicks * 100).toFixed(0) + '%', 'kicks', tally.kicks, 'wins', wins);
