// Human penalties in a shootout: conversion as taker, save rate as keeper, by strategy
const { G, team, pad, setPad, step } = require('./h.js');
function shootout(strategy) {
  const M = G.createMatch({ home: team('ARS'), away: team('LIV'), humanHome: 0, humanAway: -1, weather: 'heavy', halfLen: 150, difficulty: 2, needWinner: true });
  M.state = 'prepens'; M.stateT = 0;
  M.startShootout();
  const res = { mine: [], theirs: [] };
  let f = 0, hold = 0;
  while (M.state !== 'fulltime' && f < 60 * 300) {
    const R = M.restart;
    let ps = {};
    if (M.state === 'restart' && R && R.type === 'penalty') {
      if (R.team.human === 0 && R.readyT > 0.5) {
        hold++;
        if (strategy.take === 'A') ps = { y: strategy.y, a: hold === 2 };
        else ps = { y: strategy.y, b: hold > 1 && hold < 1 + strategy.frames };
      } else if (R.team.human < 0) {
        ps = { y: strategy.keeperY };
      }
    } else hold = 0;
    setPad(pad(0), ps);
    M.update(1 / 60);
    f++;
  }
  return M;
}
for (const s of [
  { name: 'A tap, stick neutral', take: 'A', y: 0, keeperY: 0 },
  { name: 'A tap, stick up', take: 'A', y: -1, keeperY: -1 },
  { name: 'B full power, stick up', take: 'B', frames: 40, y: -1, keeperY: 1 },
  { name: 'B half power, stick down', take: 'B', frames: 15, y: 1, keeperY: 1 },
]) {
  let mine = [0, 0], theirs = [0, 0], wins = 0;
  for (let k = 0; k < 150; k++) {
    const M = shootout(s);
    const so = M.so;
    mine[0] += so.kicks[0].filter(Boolean).length; mine[1] += so.kicks[0].length;
    theirs[0] += so.kicks[1].filter(Boolean).length; theirs[1] += so.kicks[1].length;
    if (M.winner() === 0) wins++;
  }
  console.log(s.name.padEnd(28), 'human scored', (mine[0] / mine[1] * 100).toFixed(0) + '%', '| CPU scored vs human keeper (stick ' + s.keeperY + ')', (theirs[0] / theirs[1] * 100).toFixed(0) + '%', '| shootouts won', wins + '/150');
}
