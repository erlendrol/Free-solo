'use strict';
// Rules walkthrough: forces every rule path headless and checks the state machine.
// modes -> letters, bells -> lock -> MIDNIGHT MULTIBALL -> jackpots -> super jackpot -> NORDLYS wizard,
// combos, skill shots, extra ball, R-E-N / tram stations -> sleigh -> delivery down the chimney,
// save/restore (v3) and rejection of older saves.  usage: node tools/rulestest.js
const G = require('./load.js')({ rules: true });
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const fx = [];
function mk(mode) {
  fx.length = 0;
  const g = new G.Game({ mode: mode || 'normal', fx: (t, d) => fx.push([t, d]) });
  return g;
}
const run = (g, sec) => { for (let t = 0; t < sec; t += 1 / 60) g.update(1 / 60); };
const has = (t) => fx.some((e) => e[0] === t);
// put the ball in play somewhere quiet (so mode timers run)
// cradle it on the raised left flipper
const inPlay = (g) => {
  let b = g.w.balls.find((x) => x.mode === 'play');
  if (!b) b = g.serve(false);
  b.x = 60; b.y = 800; b.vx = 0; b.vy = 0; b.auto = 0; g.state = 'play'; g.ballSave = 99;
  g.flip(0, true);
  return b;
};
function dropAll(g) { for (const d of g.w.drops) { if (d.active) { d.active = false; g.onDrop(d); } } }
function chimney(g) {
  const b = g.w.balls.find((x) => x.mode === 'play');
  const S = g.w.saucer; b.mode = 'saucer'; b.x = S.x; b.y = S.y; S.ball = b;
  g.onSaucer(b);
}
function lockShot(g) {
  const b = g.w.balls.find((x) => x.mode === 'play');
  const L = g.w.lock; b.mode = 'lock'; b.x = L.x; b.y = L.y; L.ball = b;
  g.onLock(b);
}

// ---- 1. the five modes, each completed, light N-O-R-D-L ----
{
  const g = mk();
  inPlay(g);
  for (let k = 0; k < G.MODES.length; k++) {
    dropAll(g);
    ok(g.modeLit, 'presents light the mode (' + k + ')');
    run(g, 1.6);
    const before = g.lettersLit;
    chimney(g);
    ok(g.cur && g.cur.def === G.MODES[k], 'chimney starts mode ' + G.MODES[k].name);
    run(g, 3.5); // chimney intro + VUK ride
    inPlay(g);
    const m = g.cur;
    for (let i = 0; i < m.goal && g.cur; i++) {
      if (m.def.id === 'hunt') {
        const tgt = g.cur.target;
        if (tgt === 'drops') { const d = g.w.drops.find((x) => x.active); d.active = false; g.onDrop(d); }
        else if (tgt === 'bells') { g.onStandup({ id: 'L' }); g.onStandup({ id: 'Y' }); g.onStandup({ id: 'S' }); }
        else if (tgt === 'reindeer') { g.onStandup({ id: 'R' }); }
        else g.shot(tgt);
      } else if (m.def.id === 'ride') g.shot('loop');
      else if (m.def.id === 'jump') g.onJump(null, 600 + i * 50);
      else if (m.def.id === 'tram') g.onTram(null, 250);
      else { g.shot('chimney'); }
      run(g, 1);
      inPlay(g);
    }
    ok(!g.cur && g.modes[k] === 2, 'mode ' + m.def.name + ' completed');
    ok(g.lettersLit === before + 1, 'letter for ' + m.def.name + ' (' + g.lettersLit + ')');
    run(g, 2.5);
  }
  // a failed mode: timer runs out, no letter in NORMAL
  dropAll(g); run(g, 1.6); chimney(g); run(g, 3.5); inPlay(g);
  const l0 = g.lettersLit;
  run(g, 50); inPlay(g);
  ok(!g.cur && g.lettersLit === l0, 'mode timeout ends the mode without a letter');

  // ---- 2. bells -> lock -> lock -> MIDNIGHT ----
  for (const id of ['L', 'Y', 'S']) g.onStandup({ id });
  ok(g.lockLit, 'three bells light the lock');
  lockShot(g);
  ok(g.locked === 1 && has('lock'), 'first ball locked');
  run(g, 1.6);
  ok(g.w.balls.length === 1 && g.ballInLane(), 'new ball served after lock (' + g.w.balls.length + ')');
  inPlay(g);
  run(g, 1);
  for (const id of ['L', 'Y', 'S']) g.onStandup({ id });
  run(g, 0.6);
  ok(g.lockLit, 'lock relit');
  // second lock via the bridge diverter
  ok(g.w.divert, 'bridge diverter active while lock is lit');
  {
    const b = g.w.balls[0];
    g.w.enterRail(b, 'bridge', 900);
    for (let t = 0; t < 3 && b.mode !== 'lock'; t += 1 / 480) g.w.step(1 / 480);
    ok(b.mode === 'lock', 'bridge diverts into the cathedral');
  }
  ok(g.mb === 'midnight', 'MIDNIGHT MULTIBALL started');
  run(g, 4);
  ok(g.w.balls.length === 3, 'three balls in multiball (' + g.w.balls.length + ')');
  const lt = g.lettersLit;
  ok(lt === 6, 'multiball start lit a letter (' + lt + ')');
  for (const b of g.w.balls) { if (b.mode === 'play') { b.x = 60; b.y = 800; b.vx = 0; b.vy = 0; } }
  ok(g.jackpotLit.ski && g.jackpotLit.bridge && g.jackpotLit.tram, 'three jackpots lit (ski, bridge, tram)');
  g.shot('tram');
  ok(has('jackpot') && g.lettersLit === 7, 'tram jackpot + 7th letter');
  ok(g.wizardLit, 'all seven letters light NORDLYS');
  ok(!g.superLit, 'one jackpot does not light the super yet');
  g.shot('bridge');
  ok(g.superLit && g.jackpotLit.ski, 'any two jackpots light the super jackpot, the third stays lit');
  lockShot(g);
  ok(has('superJackpot') && g.feats.super, 'super jackpot');
  run(g, 1.2);
  ok(g.jackpotLit.ski && g.jackpotLit.bridge && g.jackpotLit.tram, 'super relights all three jackpots');
  run(g, 3);
  // end the multiball: drain all but one
  g.ballSave = 0;
  while (g.w.balls.length > 1) g.onDrain(g.w.balls[g.w.balls.length - 1]);
  run(g, 0.5);
  ok(!g.mb && has('mbEnd'), 'multiball ends at one ball');

  // ---- 3. wizard ----
  inPlay(g);
  chimney(g);
  ok(g.mb === 'wizard', 'chimney starts NORDLYS wizard');
  run(g, 6);
  ok(g.w.balls.length >= 4, 'wizard has four balls (' + g.w.balls.length + ')');
  ok(G.SHOTS.length === 7, 'seven aurora shots');
  for (const s of G.SHOTS.slice(0, 6)) g.shot(s);
  ok(!has('superAurora'), 'six aurora shots are not enough');
  g.shot('tram');
  ok(has('superAurora'), 'all seven aurora shots -> super aurora');
  g.ballSave = 0;
  while (g.w.balls.length > 1) g.onDrain(g.w.balls[g.w.balls.length - 1]);
  run(g, 0.5);
  ok(!g.mb && has('wizardEnd') && g.lettersLit === 0 && g.cycles === 1, 'wizard ends, a new cycle starts');

  // ---- 4. save/restore ----
  g.letters[0] = true; g.modes[1] = 2; g.modes[4] = 1; g.locked = 1; g.bestJump = 133.3; g.score = 1234567;
  g.ren = [true, false, true]; g.stations = 2; g.sleighLit = true; g.deliveries = 2;
  const s = JSON.parse(JSON.stringify(g.serialize()));
  ok(s.v === 3, 'save format v3');
  const g2 = new G.Game({ restore: s });
  ok(g2.score === 1234567 && g2.letters[0] && g2.modes[1] === 2 && g2.modes[4] === 1 && g2.locked === 1 && g2.bestJump === 133.3 && g2.ballInLane(), 'restore v3');
  ok(g2.ren[0] && !g2.ren[1] && g2.ren[2] && g2.stations === 2 && g2.sleighLit && g2.deliveries === 2, 'restore v3: reindeer, tram stop, sleigh');
  const old = { v: 1, mode: 'normal', score: 999, ball: 2, letters: 5, lanes: [true, false, true] };
  const g3 = new G.Game({ restore: old });
  ok(g3.score === 0 && g3.ball === 1 && Array.isArray(g3.letters) && g3.lettersLit === 0, 'old v1 save is ignored');
  const v2 = Object.assign({}, s, { v: 2, modes: [2, 2, 1, 0] });
  const g5 = new G.Game({ restore: v2 });
  ok(g5.score === 0 && g5.ball === 1 && g5.modes.length === 5 && g5.modes.every((m) => m === 0), 'v2 save (before the tram) is ignored');
  const bad = Object.assign({}, s, { score: 'x', ball: 99, letters: 'oops', modes: [5, -1, 'a'], locked: 7 });
  const g4 = new G.Game({ restore: bad });
  ok(g4.score === 0 && g4.ball === 3 && g4.locked <= 1 && g4.modes.every((m) => m >= 0 && m <= 2), 'corrupt save is clamped');
}

// ---- 5. combos, skill shots, extra ball, EASY letters ----
{
  const g = mk();
  inPlay(g);
  g.shot('ski'); run(g, 1); g.shot('bridge'); run(g, 1); g.shot('loop');
  ok(fx.filter((e) => e[0] === 'combo').length === 2, 'combos within 4.5 s');
  g.launchT = g.time; g.skillDone = false;
  lockShot(g);
  ok(has('superSkill'), 'super skill shot: cathedral soon after launch');
  for (let i = 0; i < 5; i++) g.onSnowball();
  ok(g.extraBallLit, 'five snowballs light extra ball');
  run(g, 2); inPlay(g);
  g.orbitT = g.time; g.onTrigger('orbitTop');
  ok(g.extraBalls === 1, 'loop collects extra ball');
  const e = mk('easy');
  inPlay(e);
  dropAll(e); run(e, 1.6); chimney(e); run(e, 3.5); inPlay(e);
  run(e, 70); inPlay(e);
  ok(e.lettersLit === 1, 'EASY: a played (failed) mode still lights a letter');
}
// ---- 6. R-E-N, Gråkallbanen stations, the sleigh and Santa's delivery (through the physics) ----
{
  const g = mk();
  inPlay(g);
  g.onStandup({ id: 'R' }); g.onStandup({ id: 'E' });
  ok(!g.sleighLit && g.goals().shots[0] === 'reindeer', 'R-E-N partly hit: goal points at the reindeer');
  g.onStandup({ id: 'N' });
  ok(g.sleighLit && has('sleighLit'), 'R-E-N lights the sleigh');
  ok(g.goals().shots[0] === 'tram', 'goal: ride the tram to the sleigh');
  run(g, 2.5);
  ok(g.w.sl.state === 'ready', 'sleigh waits at the tram station (' + g.w.sl.state + ')');
  const lettersBefore = g.lettersLit;
  // a real tram ride: up the lane, over the town, onto the sleigh, down the chimney
  const b = g.w.balls.find((x) => x.mode === 'play');
  g.flip(0, false);
  b.x = 89.5; b.y = 492; b.vx = 0; b.vy = -620;
  let t = 0;
  while (t < 8 && !has('delivery')) { g.update(1 / 60); t += 1 / 60; }
  ok(has('tram') && has('sleighBoard') && has('delivery'), 'tram -> sleigh -> delivery down the chimney (' + t.toFixed(1) + ' s)');
  ok(!g.sleighLit && g.deliveries === 1 && g.lettersLit === lettersBefore + 1, 'delivery lights a NORDLYS letter');
  ok(g.cur && g.cur.def === G.MODES[0], 'the delivered present starts a mode at once');
  run(g, 4);
  ok(g.w.sl.state === 'home' || g.w.sl.state === 'back', 'empty sleigh flies home (' + g.w.sl.state + ')');
  // three tram rides reach LIAN and light the sleigh again
  const g6 = mk(); inPlay(g6);
  for (let i = 0; i < 3; i++) g6.onTram(null, 250);
  ok(g6.sleighLit && fx.some((e) => e[0] === 'tram' && e[1].end), 'three tram stops (LIAN) light the sleigh');
  ok(g6.stations === 0, 'tram line starts over');
  ok(fx.filter((e) => e[0] === 'combo').length >= 1, 'tram rides combo');
  // tram fail: a weak ball rolls back
  const g7 = mk(); const b7 = inPlay(g7); g7.flip(0, false);
  b7.x = 89.5; b7.y = 486; b7.vx = 0; b7.vy = -260;
  run(g7, 1.5);
  ok(fx.some((e) => e[0] === 'tramFail') && !fx.some((e) => e[0] === 'tram'), 'weak tram shot rolls back');
  // tram spinner scores
  ok(g7.stats.tramSpins > 0 || fx.some((e) => e[0] === 'spin'), 'tram lane spinner spins');
}
console.log(fails ? fails + ' FAILURE(S)' : 'ALL RULES CHECKS PASSED');
process.exit(fails ? 1 : 0);
