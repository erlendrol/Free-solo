// ASSIST balance: scripted inputs per human side, goals reported.
// usage: node fotball/tools/assist.js fotball [matches] [halfLenSeconds] [scenario]
// drivers: none (no input), tap (a button now and then), bot (simple competent player), monkey (random)
global.window = globalThis;
global.localStorage = { getItem: () => null, setItem: () => {} };
const fs = require('fs');
const dir = process.argv[2] || require('path').join(__dirname, '..'); // game folder (default: the folder above tools/)
for (const f of ['core', 'input', 'font', 'audio', 'music', 'data', 'sprites', 'match']) eval(fs.readFileSync(`${dir}/js/${f}.js`, 'utf8'));
const G = window.G;
const P = G.PITCH;
const N = +process.argv[3] || 6;
const HALF = +process.argv[4] || 150;
const ONLY = process.argv[5] || '';
if (process.env.TUNE_CPU) Object.assign(G.ASSIST.cpu, JSON.parse(process.env.TUNE_CPU));
if (process.env.TUNE_HUMAN) Object.assign(G.ASSIST.human, JSON.parse(process.env.TUNE_HUMAN));
const WOBBLE = +(process.env.WOBBLE || 2.2);

function clear(pad) {
  pad.prevA = pad.a; pad.prevB = pad.b;
  pad.x = pad.y = 0; pad.a = pad.b = false;
}
function finish(pad) {
  pad.aP = pad.a && !pad.prevA; pad.bP = pad.b && !pad.prevB;
  pad.aR = !pad.a && pad.prevA; pad.bR = !pad.b && pad.prevB;
}
const drivers = {
  none() {},
  tap(M, t, pad, st) {
    st.t = (st.t || 2) - 1 / 60;
    if (st.t <= 0) { st.t = 1.5 + Math.random() * 3; pad.a = Math.random() < 0.5; pad.b = !pad.a; }
  },
  monkey(M, t, pad, st) {
    st.t = (st.t || 0) - 1 / 60;
    if (st.t <= 0) { st.t = 0.2 + Math.random(); const a = Math.random() * 7, m = Math.random() < 0.3 ? 0 : 1; st.x = Math.cos(a) * m; st.y = Math.sin(a) * m; }
    pad.x = st.x; pad.y = st.y;
    pad.a = Math.random() < 0.02; pad.b = Math.random() < 0.02;
  },
  wobbly(M, t, pad, st) {
    // an inexperienced player: roughly toward the ball / goal, wobbly, lets go often, presses now and then
    const c = t.controlled;
    st.t = (st.t || 0) - 1 / 60;
    st.p = (st.p || 1.5) - 1 / 60;
    if (st.t <= 0 && c) {
      st.t = 0.3 + Math.random() * 0.6;
      const own = M.ball.owner === c;
      const tx = own ? (t.side === 0 ? P.PW : 0) : M.ball.x, ty = own ? P.CY : M.ball.y;
      const a = Math.atan2(ty - c.y, tx - c.x) + (Math.random() - 0.5) * WOBBLE;
      const m = Math.random() < 0.35 ? 0 : 1;
      st.x = Math.cos(a) * m; st.y = Math.sin(a) * m;
    }
    pad.x = st.x || 0; pad.y = st.y || 0;
    if (st.p <= 0) { st.p = 1 + Math.random() * 2.5; pad.a = Math.random() < 0.5; pad.b = !pad.a; }
  },
  bot(M, t, pad, st) {
    const c = t.controlled;
    if (M.state === 'restart' && M.restart.phase === 'ready' && M.restart.team === t && M.restart.readyT > 0.8) { pad.a = true; return; }
    if (!c || M.state !== 'play') return;
    const gx = t.side === 0 ? P.PW : 0;
    if (M.ball.owner === c) {
      const dx = gx - c.x, dy = P.CY - c.y, d = Math.hypot(dx, dy);
      pad.x = dx / d; pad.y = dy / d;
      let near = 1e9; for (const q of t.opp.players) near = Math.min(near, Math.hypot(q.x - c.x, q.y - c.y));
      if (d < 170) { st.hold = (st.hold || 0) + 1; pad.b = st.hold < 18; if (st.hold >= 18) st.hold = 0; }
      else if (near < 12 && Math.random() < 0.05) pad.a = true;
    } else {
      st.hold = 0;
      const dx = M.ball.x - c.x, dy = M.ball.y - c.y, d = Math.hypot(dx, dy) || 1;
      pad.x = dx / d; pad.y = dy / d;
    }
  },
};

function run(name, opts) {
  const tot = { gf: 0, ga: 0, w: 0, d: 0, l: 0, shots: [0, 0], fouls: [0, 0], slides: 0 };
  const per = [];
  for (let m = 0; m < N; m++) {
    const home = G.TEAMS[(m * 3) % 22], away = G.TEAMS[(m * 3 + 2) % 22];
    const two = opts.drivers[1] != null;
    const M = G.createMatch({
      home, away, humanHome: 0, humanAway: two ? 1 : -1, twoPlayer: two, touch2p: two,
      weather: G.WEATHER_ORDER[m % 4], halfLen: HALF, difficulty: opts.diff == null ? 0 : opts.diff, assist: opts.assist,
    });
    const st = [{}, {}];
    let f = 0;
    while (M.state !== 'fulltime' && f < 60 * (HALF * 2 + 300)) {
      if (M.state === 'halftime') M.startSecondHalf();
      if (M.state === 'replay') M.skipReplay();
      for (const t of M.teams) {
        if (t.human < 0) continue;
        const pad = G.input.pads[t.human];
        clear(pad);
        drivers[opts.drivers[t.human]](M, t, pad, st[t.human]);
        finish(pad);
      }
      M.update(1 / 60); f++;
      for (const t of M.teams) if (t.assist) for (const p of t.players) if (p.state === 'slide' && p.stateT > 0.44 && t.controlled === p) tot.slides++;
    }
    const a = M.teams[0].score, b = M.teams[1].score;
    tot.gf += a; tot.ga += b;
    if (a > b) tot.w++; else if (a === b) tot.d++; else tot.l++;
    for (const i of [0, 1]) { tot.shots[i] += M.stats.shots[i]; tot.fouls[i] += M.stats.fouls[i]; }
    per.push(`${a}-${b}`);
  }
  console.log(`${name.padEnd(34)} ${tot.gf}-${tot.ga}  W${tot.w} D${tot.d} L${tot.l}  shots ${tot.shots.join('/')}  fouls ${tot.fouls.join('/')}  [${per.join(' ')}]${tot.slides ? '  SLIDES BY ASSISTED: ' + tot.slides : ''}`);
  return tot;
}

const S = {
  passive_vs_junior: () => run('assisted passive vs JUNIOR', { drivers: ['none'], assist: [true, false], diff: 0 }),
  tapper_vs_junior: () => run('assisted tapper vs JUNIOR', { drivers: ['tap'], assist: [true, false], diff: 0 }),
  plain_passive_vs_junior: () => run('(no assist) passive vs JUNIOR', { drivers: ['none'], assist: [false, false], diff: 0 }),
  plain_tapper_vs_junior: () => run('(no assist) tapper vs JUNIOR', { drivers: ['tap'], assist: [false, false], diff: 0 }),
  wobbly_vs_junior: () => run('assisted wobbly vs JUNIOR', { drivers: ['wobbly'], assist: [true, false], diff: 0 }),
  plain_wobbly_vs_junior: () => run('(no assist) wobbly vs JUNIOR', { drivers: ['wobbly'], assist: [false, false], diff: 0 }),
  tapper_vs_easy: () => run('assisted tapper vs EASY', { drivers: ['tap'], assist: [true, false], diff: 1 }),
  bot_vs_assisted_passive: () => run('2P bot vs assisted passive', { drivers: ['bot', 'none'], assist: [false, true] }),
  bot_vs_assisted_tapper: () => run('2P bot vs assisted tapper', { drivers: ['bot', 'tap'], assist: [false, true] }),
  assisted_tapper_vs_bot: () => run('2P assisted tapper vs bot', { drivers: ['tap', 'bot'], assist: [true, false] }),
  bot_vs_plain_passive: () => run('2P bot vs passive (no assist)', { drivers: ['bot', 'none'], assist: [false, false] }),
  bot_vs_assisted_wobbly: () => run('2P bot vs assisted wobbly', { drivers: ['bot', 'wobbly'], assist: [false, true] }),
  bot_vs_bot: () => run('2P bot vs bot', { drivers: ['bot', 'bot'], assist: [false, false] }),
  assisted_monkey_2p: () => run('2P assisted monkey vs monkey', { drivers: ['monkey', 'monkey'], assist: [true, true] }),
};
for (const k of Object.keys(S)) if (!ONLY || k.includes(ONLY)) S[k]();
