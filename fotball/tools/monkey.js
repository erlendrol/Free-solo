// Random-input stress test: mashes the controls in every mode and checks invariants.
// usage: node fotball/tools/monkey.js fotball [matches] [halfLenSeconds]
global.window = globalThis;
global.localStorage = { getItem: () => null, setItem: () => {} };
const fs = require('fs');
const dir = process.argv[2] || require('path').join(__dirname, '..'); // game folder (default: the folder above tools/)
for (const f of ['core', 'input', 'font', 'audio', 'music', 'data', 'sprites', 'match']) eval(fs.readFileSync(`${dir}/js/${f}.js`, 'utf8'));
const G = window.G;
const P = G.PITCH;
const N = +process.argv[3] || 30;
const HALF = +process.argv[4] || 45;

function monkeyPad(pad, st) {
  st.t -= 1 / 60;
  if (st.t <= 0) {
    st.t = 0.2 + Math.random() * 1.2;
    const a = Math.random() * Math.PI * 2, m = Math.random() < 0.15 ? 0 : 0.5 + Math.random() * 0.5;
    st.x = Math.cos(a) * m; st.y = Math.sin(a) * m;
  }
  pad.prevA = pad.a; pad.prevB = pad.b;
  pad.x = st.x; pad.y = st.y;
  if (st.bHold > 0) st.bHold--; else if (Math.random() < 0.015) st.bHold = 1 + Math.floor(Math.random() * 45);
  pad.a = Math.random() < 0.02;
  pad.b = st.bHold > 0;
  pad.aP = pad.a && !pad.prevA; pad.bP = pad.b && !pad.prevB;
  pad.aR = !pad.a && pad.prevA; pad.bR = !pad.b && pad.prevB;
}

const problems = [];
const LIMITS = { restart: 15, goal: 4, replay: 9, soresult: 3, prepens: 1e9, halftime: 1e9 };
let totalFrames = 0;
for (let m = 0; m < N; m++) {
  // 0: 1P, 1: 2P, 2: cup (needs a winner), 3: 1P junior, 4: 2P one screen + assist (needs a winner), 5: 1P junior + assist
  const mode = m % 6;
  const home = G.TEAMS[(m * 5) % 22], away = G.TEAMS[(m * 5 + 3) % 22];
  const two = mode === 1 || mode === 4;
  const M = G.createMatch({
    home, away, humanHome: 0, humanAway: two ? 1 : -1, weather: G.WEATHER_ORDER[m % 4], halfLen: HALF,
    difficulty: mode === 3 || mode === 5 ? 0 : m % 4, needWinner: mode === 2 || mode === 4, santa: m % 2 === 0,
    twoPlayer: two, touch2p: mode === 4, assist: mode === 4 ? [m % 12 < 6, true] : mode === 5 ? [true, false] : null,
  });
  let soSeat = null;
  const st = [{ t: 0, x: 0, y: 0, bHold: 0 }, { t: 0, x: 0, y: 0, bHold: 0 }];
  let f = 0, stateT = 0, lastState = M.state, still = 0;
  const label = `#${m} ${home.id}-${away.id} mode${mode}`;
  while (M.state !== 'fulltime' && f < 60 * (HALF * 2 + 400)) {
    if (M.state === 'halftime' && M.stateT > 1) M.startSecondHalf();
    if (M.state === 'prepens' && M.stateT > 1) M.startShootout();
    if (M.state === 'replay' && Math.random() < 0.01) M.skipReplay();
    monkeyPad(G.input.pads[0], st[0]);
    monkeyPad(G.input.pads[1], st[1]);
    M.update(1 / 60);
    f++;
    if (M.state !== lastState) { stateT = 0; lastState = M.state; } else stateT += 1 / 60;
    if (LIMITS[M.state] && stateT > LIMITS[M.state]) { problems.push(`${label}: stuck in ${M.state} (${M.restart ? M.restart.type + '/' + M.restart.phase : ''})`); break; }
    const b = M.ball;
    const bad = (v) => !Number.isFinite(v);
    if (bad(b.x) || bad(b.y) || bad(b.z) || M.players.some((p) => bad(p.x) || bad(p.y)) || bad(M.ref.x)) { problems.push(`${label}: NaN at frame ${f}`); break; }
    if (b.x < -61 || b.x > P.PW + 61 || b.y < -61 || b.y > P.PH + 61) { problems.push(`${label}: ball escaped ${b.x.toFixed(0)},${b.y.toFixed(0)} state ${M.state}`); }
    if (b.owner && b.owner.state !== 'run' && b.owner.state !== 'hold') { problems.push(`${label}: owner in state ${b.owner.state}`); }
    if (M.state === 'play' && !M.so && !b.owner && Math.hypot(b.vx, b.vy) < 1 && b.z <= 0) still++; else still = 0;
    if (still > 60 * 10) { problems.push(`${label}: dead ball for 10s at ${b.x.toFixed(0)},${b.y.toFixed(0)}`); still = 0; }
    for (const t of M.teams) if (t.assist && t.players.some((p) => p.state === 'slide')) problems.push(`${label}: assisted side slid`);
    if (M.so) { const s = M.teams.map((t) => M.seat(t)).join(); if (soSeat && s !== soSeat) problems.push(`${label}: seats moved in shootout`); soSeat = s; }
    else if (M.seat(M.teams[0]) !== M.teams[0].side) problems.push(`${label}: seat does not follow side`);
  }
  totalFrames += f;
  if (M.state !== 'fulltime') problems.push(`${label}: did not finish (state ${M.state})`);
  if ((mode === 2 || mode === 4) && M.winner() < 0) problems.push(`${label}: cup match without a winner`);
  for (const t of M.teams) if (t.assist && M.stats.fouls[t.i]) problems.push(`${label}: fouls by assisted side`);
  const pens = M.pens();
  console.log(`${label} ${M.teams[0].score}-${M.teams[1].score}${pens ? ` (p ${pens[0]}-${pens[1]})` : ''} shots ${M.stats.shots.join('/')} fouls ${M.stats.fouls.join('/')} corners ${M.stats.corners.join('/')} secs ${(f / 60).toFixed(0)}`);
}
console.log(`\n${N} matches, ${(totalFrames / 3600).toFixed(1)} min simulated`);
const uniq = [...new Set(problems)];
console.log(uniq.length ? 'PROBLEMS:\n' + uniq.slice(0, 40).join('\n') + (uniq.length > 40 ? `\n... ${uniq.length} total` : '') : 'NO PROBLEMS');
