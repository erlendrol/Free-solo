'use strict';
// Soak test: auto-flip bot plays full games headless. Reports ball lifetime, rescues, escapes, events.
// usage: node tools/soak.js [games] [skill] [mode]
const G = require('./load.js')({ rules: true });
const games = parseInt(process.argv[2] || '20', 10);
const skill = parseFloat(process.argv[3] || '0.85');
const mode = process.argv[4] || 'normal';
const tot = {}; let scores = [], ballTimes = [], simTime = 0, crossings = 0, nan = 0, maxBalls = 0, fxc = {}, letters = 0, maxLetters = 0, stuckLog = [];
const t0 = Date.now();
for (let gi = 0; gi < games; gi++) {
  let ballStart = 0, t = 0;
  const g = new G.Game({ mode, fx: (type, d) => {
    fxc[type] = (fxc[type] || 0) + 1;
    if (type === 'drain') ballTimes.push(t - ballStart);
    if (type === 'ballStart' || type === 'shootAgain') ballStart = t;
    if (type === 'rescue' && stuckLog.length < 12) stuckLog.push(d.why + '@' + Math.round(d.x) + ',' + Math.round(d.y));
  } });
  const bot = new G.Bot(g, skill);
  const dt = 1 / 60;
  while (!g.over && t < 60 * 40) {
    bot.update(dt);
    if (Math.random() < 0.0015) g.nudge((Math.random() - 0.5) * 120, -100);
    g.update(dt);
    t += dt;
    maxBalls = Math.max(maxBalls, g.w.balls.length);
    for (const b of g.w.balls) {
      if (b.mode === 'play' && (b.x < 0 || b.x > 256 || b.y < 0 || !isFinite(b.x))) { console.log('ESCAPE', b.x, b.y); }
    }
  }
  simTime += t;
  crossings += g.w.stats.crossings; nan += g.w.stats.nan;
  scores.push(g.score);
  letters += g.lettersLit + g.cycles * 7; maxLetters = Math.max(maxLetters, g.lettersLit + g.cycles * 7);
  for (const k in g.stats) tot[k] = (tot[k] || 0) + g.stats[k];
  if (!g.over) console.log('game', gi, 'did not finish');
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
console.log(`games ${games} skill ${skill} mode ${mode} | sim ${(simTime / 60).toFixed(1)} min in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(`avg score ${Math.round(avg(scores)).toLocaleString()} | avg ball life ${avg(ballTimes).toFixed(1)} s (n=${ballTimes.length}) | max simultaneous balls ${maxBalls} | letters/game ${(letters / games).toFixed(2)} (max ${maxLetters})`);
console.log('per game:', Object.entries(tot).map(([k, v]) => `${k}=${(v / games).toFixed(2)}`).join(' '));
console.log(`crossings(anti-tunnel saves) ${crossings} nan ${nan}`);
if (stuckLog.length) console.log('rescues:', stuckLog.join(' '));
if (process.env.FX) console.log('fx:', JSON.stringify(fxc));
