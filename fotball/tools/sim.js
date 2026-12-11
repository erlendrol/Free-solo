// Headless CPU-vs-CPU match simulation for balancing
global.window = globalThis;
global.localStorage = { getItem: () => null, setItem: () => {} };
global.performance = global.performance || { now: () => Date.now() };
const fs = require('fs');
const dir = process.argv[2] || require('path').join(__dirname, '..'); // game folder (default: the folder above tools/)
for (const f of ['core', 'input', 'font', 'audio', 'music', 'data', 'sprites', 'match']) {
  eval(fs.readFileSync(`${dir}/js/${f}.js`, 'utf8'));
}
const G = window.G;
const N = +process.argv[3] || 6;
const half = +process.argv[4] || 150;
const weather = process.argv[5] || 'heavy';
let tot = { goals: 0, shots: 0, onT: 0, corners: 0, fouls: 0, pens: 0, restarts: {}, stuck: 0 };
for (let m = 0; m < N; m++) {
  const a = G.TEAMS[m % G.TEAMS.length], b = G.TEAMS[(m * 7 + 3) % G.TEAMS.length];
  const M = G.createMatch({ home: a, away: b, humanHome: -1, humanAway: -1, weather, halfLen: half, difficulty: 2 });
  let frames = 0, still = 0, lastState = '', states = {};
  while (M.state !== 'fulltime' && frames < 60 * 60 * 30) {
    if (M.state === 'halftime') M.startSecondHalf();
    if (M.state === 'replay') M.skipReplay();
    M.update(1 / 60);
    frames++;
    states[M.state] = (states[M.state] || 0) + 1;
    if (M.state === 'restart' && lastState !== 'restart') { const t = M.restart.type; tot.restarts[t] = (tot.restarts[t] || 0) + 1; }
    lastState = M.state;
    const sp = Math.hypot(M.ball.vx, M.ball.vy);
    if (M.state === 'play' && !M.ball.owner && sp < 1) still++; else still = 0;
    if (still > 60 * 6) { tot.stuck++; still = 0; console.log('  stuck ball at', M.ball.x.toFixed(0), M.ball.y.toFixed(0)); }
    for (const p of M.players) if (!isFinite(p.x) || !isFinite(p.y)) { console.log('NaN player', p.name); process.exit(1); }
    if (!isFinite(M.ball.x)) { console.log('NaN ball'); process.exit(1); }
  }
  tot.goals += M.teams[0].score + M.teams[1].score;
  tot.shots += M.stats.shots[0] + M.stats.shots[1];
  tot.onT += M.stats.onTarget[0] + M.stats.onTarget[1];
  tot.corners += M.stats.corners[0] + M.stats.corners[1];
  tot.fouls += M.stats.fouls[0] + M.stats.fouls[1];
  const poss = M.stats.poss;
  console.log(`${a.id} ${M.teams[0].score}-${M.teams[1].score} ${b.id}  shots ${M.stats.shots.join('/')}  onT ${M.stats.onTarget.join("/")} pas ${M.stats.passes.join("/")} tk ${M.stats.tackles.join("/")} sv ${M.stats.saves.join("/")}  poss ${(poss[0] / (poss[0] + poss[1]) * 100).toFixed(0)}%  frames ${frames}  states ${JSON.stringify(Object.fromEntries(Object.entries(states).map(([k, v]) => [k, Math.round(v / 60)])))}`);
}
console.log('TOTAL', JSON.stringify(tot), 'goals/match', (tot.goals / N).toFixed(2));
